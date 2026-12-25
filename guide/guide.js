// Shows the sample site in each .shot. Every shot follows the current picks, except where its own
// data-art or data-sky says which option it stands for.
const pageWidth = 760;
const shots = [...document.querySelectorAll('.shot')].map(shot => ({ shot, own: { ...shot.dataset } }));
const options = [...document.querySelectorAll('[data-q][data-opt]')];

// The viewer marks picks with data-dfd. Outside the viewer the default counts.
function picked(question) {
  const choices = options.filter(option => option.dataset.q === question);
  const marked = choices.some(option => option.dataset.dfd);
  return choices.find(option => marked ? option.dataset.dfd === 'selected' : option.hasAttribute('data-rec'))?.dataset.opt ?? '';
}

function update() {
  const picks = { art: picked('Q1'), sky: picked('Q2') };
  for (const { shot, own } of shots) {
    const page = shot.firstChild.contentDocument?.documentElement;
    if (page) Object.assign(page.dataset, picks, own);
  }
}

for (const { shot } of shots) {
  const frame = document.createElement('iframe');
  frame.src = 'site/index.html';
  frame.tabIndex = -1;
  frame.inert = true;
  frame.setAttribute('aria-hidden', 'true');
  frame.onload = () => {
    const page = frame.contentDocument;
    const styles = page.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = new URL('../options.css', location.href);
    page.head.append(styles);
    page.documentElement.style.overflow = 'hidden';
    update();
  };
  shot.append(frame);
  new ResizeObserver(() => { frame.style.scale = shot.clientWidth / pageWidth; }).observe(shot);
}

const observer = new MutationObserver(update);
for (const option of options) observer.observe(option, { attributeFilter: ['data-dfd'] });
