# What boards can do

These are ideas you can use as needed. Make the board look like whatever suits the subject.

## Options and a default

Use options when the owner can choose from a short list. Give options for the same question a shared `data-q`. Put `data-rec` on the default.

```html
<button type="button" data-q="Q1" data-opt="a" data-rec>Quiet</button>
<button type="button" data-q="Q1" data-opt="b">Bright</button>
```

## A text answer

Use a field for an answer you cannot list in advance, such as a name.

```html
<label>Name <input data-q="Q2" data-text></label>
```

## Options side by side

Put options in a row that wraps so small differences are easy to compare. See the option group in [board-questions.html](board-questions.html).

## A preview that follows a choice

Use a shared preview when it needs more room than each option card. See the selected-option observer in [board-preview.html](board-preview.html).

## Preview-only switches and sliders

Let the owner try a background or scale with the switches and slider in [board-preview.html](board-preview.html). These values are not saved. If you need the answer, make it a question.

## Image previews

Copy [image-preview.js](image-preview.js) beside the board. Load it once after the body opens. Pass full image paths, including for cards that show thumbnails. The helper controls the modal and copies the full image in DFDesigner.

```html
<button id="enlarge">Enlarge</button>
<script src="image-preview.js"></script>
<script>
const images = [
  { src: 'before.png', label: 'Original' },
  { src: 'after.png', label: 'Revision' }
];
let index = 1;
const preview = DFDPreview.create({ step: by => show(index + by) });
function show(i) {
  index = (i + images.length) % images.length;
  preview.show({ ...images[index], reference: images[0],
    neighbors: [-1, 1].map(by => images[(index + by + images.length) % images.length].src) });
}
document.getElementById('enlarge').onclick = () => show(index);
</script>
```

For one picture, omit `step` and call `preview.show({src, label})`. Hold H to see the supplied reference or the first image opened. Use `reset: true` for an unrelated crop. Pass extra buttons or selectors as `controls` and a cleanup function as `onClose` to `create`. To add Copy image beside an inline preview, call `DFDPreview.bindCopy(button, () => fullSizeImageElement)` and call its returned reset function when the selection changes.

## Before and after

Show the starting point beside the change so the owner can judge the difference.

```html
<figure><img src="before.png" alt="Original layout"><figcaption>Before</figcaption></figure>
<figure><img src="after.png" alt="Revised layout"><figcaption>After</figcaption></figure>
```

## GIF and video

Show motion when timing matters. Use an image for a GIF and player controls for a video.

```html
<img src="motion.gif" alt="Panel opening animation">
<video src="demo.mp4" controls playsinline></video>
```

## Several items or extra files

Put viewable files at the top level to give them their own previews. Use `pass.yaml` to order and name the items that need a particular sequence.

```yaml
items:
  - file: board.html
    title: Layout choices
  - file: after.png
    title: Revised layout
```

## Website links

Link out when the owner needs to inspect a live site.

```html
<a href="https://example.com/">View the website</a>
```

## The files folder

Point the header at the finished files when a board presents them from a separate folder. Add this to `pass.yaml` and show the pass again.

```yaml
files: ../finished
```
