function prepareImage(position, limit) {
  const viewport = innerHeight;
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
    const root = document.scrollingElement;
    const style = document.createElement('style');
    style.textContent = '*,*::before,*::after{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}';
    document.head.append(style);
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
      if (contentHeight > limit) return { height: contentHeight };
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

// Printing repeats fixed elements on every page and cuts through whatever sits on a page edge.
function preparePages(pageHeight) {
  for (const node of document.body.querySelectorAll('*')) {
    const { position } = getComputedStyle(node);
    if (position === 'fixed') node.style.setProperty('position', 'absolute', 'important');
    if (position === 'sticky') {
      node.style.setProperty('position', 'relative', 'important');
      node.style.setProperty('inset', 'auto', 'important');
    }
    if (node.getBoundingClientRect().height <= pageHeight * .4) node.style.setProperty('break-inside', 'avoid');
    if (/^h[1-6]$/.test(node.localName)) node.style.setProperty('break-after', 'avoid');
  }
  // Links to neighbouring files cannot work in a PDF and would print a path from this computer.
  for (const link of document.querySelectorAll('a[href],area[href]')) {
    if (!link.getAttribute('href').startsWith('#') && !/^(?:https?|mailto|tel):$/.test(link.protocol)) link.removeAttribute('href');
  }
}

export async function imageBoard(send, url, { width, height, position, initScript, pdf }, signal) {
  // Printing lays the page out again at the paper size. Starting there keeps what scripts have placed in line.
  if (pdf) height = Math.round(width * Math.SQRT2);
  const measure = (deviceScaleFactor = 1) => send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor, mobile: false,
  });
  await measure();
  if (pdf) await send('Emulation.setEmulatedMedia', { media: 'screen' });
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: initScript });
  const { errorText } = await send('Page.navigate', { url });
  if (errorText) throw new Error(errorText);
  const response = await send('Runtime.evaluate', {
    expression: `(${prepareImage})(${JSON.stringify(position ?? null)}, ${pdf ? Number.MAX_SAFE_INTEGER : 16384})`, returnByValue: true, awaitPromise: true,
  });
  if (response.exceptionDetails) throw new Error('Could not render the whole board: ' + response.exceptionDetails.exception?.description);
  const { height: fullHeight, partial } = response.result.value;
  if (pdf) {
    const prepared = await send('Runtime.evaluate', { expression: `(${preparePages})(${height})` });
    if (prepared.exceptionDetails) throw new Error('Could not lay out the pages: ' + prepared.exceptionDetails.exception?.description);
    signal.throwIfAborted();
    const { data } = await send('Page.printToPDF', {
      paperWidth: width / 96, paperHeight: height / 96, marginTop: 0, marginRight: 0, marginBottom: 0, marginLeft: 0,
      printBackground: true, generateTaggedPDF: true, generateDocumentOutline: true,
    });
    return { data: Buffer.from(data, 'base64'), partial };
  }
  if (fullHeight > 16384) throw Object.assign(new Error('Too long for one image.'), { code: 'share-height' });
  const scale = fullHeight * 2 > 16384 ? 1 : 2;
  await measure(scale);
  signal.throwIfAborted();
  const { data } = await send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: !partial, fromSurface: true,
    ...(partial ? {} : { clip: { x: 0, y: 0, width, height: fullHeight, scale: 1 } }),
  });
  return { data: Buffer.from(data, 'base64'), partial };
}
