import { element } from './dom.js';

let drag;
let deferredRender;

function projectInsertion(sections, y) {
  let previous;
  for (const [index, section] of sections.entries()) {
    const next = section.getBoundingClientRect();
    if (y < next.top + next.height / 2) {
      return { index, center: previous ? (previous.bottom + next.top) / 2 : next.top - 3 };
    }
    previous = next;
  }
  return { index: sections.length, center: previous.bottom + 3 };
}

function wireProjectOrder(section, projects, band, line, index, move) {
  const header = section.querySelector('.project-toggle');
  header.draggable = true;
  header.onkeydown = event => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const target = index + (event.key === 'ArrowUp' ? -1 : 1);
    if (target >= 0 && target < projects.length) move(index, target);
  };
  header.ondragstart = event => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', projects[index]);
    drag = { band, line, index };
    section.classList.add('project-dragging');
  };
  header.ondragend = () => {
    if (drag?.band !== band || drag.index !== index) return;
    line.hidden = true;
    section.classList.remove('project-dragging');
    drag = undefined;
    const render = deferredRender;
    deferredRender = undefined;
    render?.();
  };
}

export function wireBandOrder(band, sections, projects, move) {
  const line = element('div', 'drop-line');
  line.hidden = true;
  band.append(line);
  sections.forEach((section, index) => wireProjectOrder(section, projects, band, line, index, move));

  const targetIndex = index => index - Number(drag.index < index);
  band.ondragover = event => {
    if (!drag) return;
    const insertion = drag.band === band ? projectInsertion(sections, event.clientY) : null;
    const allowed = insertion && targetIndex(insertion.index) !== drag.index;
    event.dataTransfer.dropEffect = allowed ? 'move' : 'none';
    if (allowed) {
      event.preventDefault();
      // Center the 2 px line between the neighboring project sections.
      line.style.top = (insertion.center - band.getBoundingClientRect().top - 1) + 'px';
      line.hidden = false;
    } else {
      drag.line.hidden = true;
    }
  };
  band.ondragleave = event => {
    if (!band.contains(event.relatedTarget)) line.hidden = true;
  };
  band.ondrop = event => {
    if (drag?.band !== band) return;
    event.preventDefault();
    line.hidden = true;
    const target = targetIndex(projectInsertion(sections, event.clientY).index);
    if (target !== drag.index) move(drag.index, target);
  };
}


export function deferDuringDrag(render) {
  if (!drag) return false;
  deferredRender = render;
  return true;
}
