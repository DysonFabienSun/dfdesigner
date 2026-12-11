export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export async function api(url, data) {
  const response = await fetch(url, data === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Request failed');
  return result;
}

export function route(id, item) {
  return '#/pass/' + id + (item === undefined ? '' : '/' + encodeURIComponent(item));
}

export function isRasterImage(item) {
  return item.kind === 'image' && !item.file.toLowerCase().endsWith('.svg');
}

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// When the item was first generated, e.g. "9 Dec 13:24" (year added outside the current year).
export function itemTime(item, className) {
  if (!item.firstSeenAt) return null;
  const time = new Date(item.firstSeenAt);
  const pad = value => String(value).padStart(2, '0');
  const year = time.getFullYear() === new Date().getFullYear() ? '' : ' ' + time.getFullYear();
  const label = element('time', className,
    `${time.getDate()} ${monthNames[time.getMonth()]}${year} ${pad(time.getHours())}:${pad(time.getMinutes())}`);
  label.dateTime = item.firstSeenAt;
  label.title = 'First generated ' + time.toLocaleString();
  return label;
}
