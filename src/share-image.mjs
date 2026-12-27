function prepareImage(position) {
  const root = document.scrollingElement;
  const viewport = innerHeight;
  const style = document.createElement('style');
  style.textContent = '*,*::before,*::after{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}';
  document.head.append(style);
  const nextFrame = () => new Promise(done => requestAnimationFrame(done));
  const scroll = async node => {
    const step = Math.max(1, Math.floor(node.clientHeight * .8));
    const height = node.scrollHeight;
    for (let y = 0; y < height; y += step) {
      node.scrollTo({ top: y, behavior: 'instant' });
      await nextFrame();
    }
    node.scrollTo({ top: 0, behavior: 'instant' });
  };
  return (async () => {
    if (document.readyState !== 'complete') await new Promise(done => addEventListener('load', done, { once: true }));
    await document.fonts.ready;
    const candidates = [...document.body.querySelectorAll('*')].filter(node => {
      const box = node.getBoundingClientRect();
      return box.width > innerWidth / 4 && box.height > viewport / 4 &&
        node.scrollHeight > node.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(node).overflowY);
    }).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
    const main = candidates.find(node => node.clientWidth >= innerWidth * .6 && node.clientHeight >= viewport * .55);
    let partial = false;
    if (root.scrollHeight > viewport + 2) {
      await scroll(root);
      partial = candidates.length > 0;
    } else if (main && candidates.every(node => node === main || main.contains(node))) {
      await scroll(main);
      const contentHeight = main.scrollHeight;
      if (contentHeight > 16384) return { height: contentHeight };
      main.style.setProperty('height', contentHeight + 'px', 'important');
      main.style.setProperty('max-height', 'none', 'important');
      main.style.setProperty('min-height', contentHeight + 'px', 'important');
      for (let node = main; node; node = node.parentElement) {
        node.style.setProperty('overflow', 'visible', 'important');
        if (node === main) continue;
        node.style.setProperty('height', 'auto', 'important');
        node.style.setProperty('max-height', 'none', 'important');
      }
      await nextFrame();
      partial = main.getBoundingClientRect().height < contentHeight;
    } else {
      partial = candidates.length > 0;
      await scroll(root);
    }
    await Promise.allSettled([...document.images].filter(image => image.currentSrc).map(image => image.decode()));
    if (partial && position) {
      let node = root;
      if (position.target) {
        try { node = document.querySelector(position.target) ?? root; } catch {}
      }
      node.scrollTo({ left: position.x, top: position.y, behavior: 'instant' });
    }
    await nextFrame();
    return { height: partial ? viewport : Math.max(viewport, root.scrollHeight), partial };
  })();
}

export async function imageBoard(send, url, { width, height, position }, signal) {
  const measure = (deviceScaleFactor = 1) => send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor, mobile: false,
  });
  await measure();
  const { errorText } = await send('Page.navigate', { url });
  if (errorText) throw new Error(errorText);
  const response = await send('Runtime.evaluate', {
    expression: `(${prepareImage})(${JSON.stringify(position ?? null)})`, returnByValue: true, awaitPromise: true,
  });
  if (response.exceptionDetails) throw new Error('Could not render the whole board.');
  const { height: fullHeight, partial } = response.result.value;
  if (fullHeight > 16384) throw Object.assign(new Error('Too long for one image.'), { code: 'share-height' });
  const scale = fullHeight * 2 > 16384 ? 1 : 2;
  await measure(scale);
  signal.throwIfAborted();
  const { data } = await send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: !partial, fromSurface: true,
    ...(partial ? {} : { clip: { x: 0, y: 0, width, height: fullHeight, scale: 1 } }),
  });
  return { png: Buffer.from(data, 'base64'), partial };
}
