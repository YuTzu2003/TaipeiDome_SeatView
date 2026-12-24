// Fallback for browsers without the experimental HTML-in-Canvas API
// (Chrome's "Experimental Web Platform features" flag). The page keeps showing
// the live DOM; this paints a copy of its <img>/<svg> content to a canvas so
// the WebGL effects still have something to refract, magnify or dither.
const SVG_STYLES = ['fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'paint-order', 'opacity',
  'font-family', 'font-size', 'font-weight', 'filter'];

function svgToImage(svg, width, height) {
  const clone = svg.cloneNode(true);
  const live = svg.querySelectorAll('*'), copies = clone.querySelectorAll('*');
  live.forEach((element, index) => {
    const style = getComputedStyle(element);
    for (const name of SVG_STYLES) copies[index].style.setProperty(name, style.getPropertyValue(name));
  });
  clone.setAttribute('width', width);
  clone.setAttribute('height', height);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  return image.decode().then(() => image);
}

function backdropColors(element) {
  const colors = [];
  for (let node = element; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (color === 'transparent' || color === 'rgba(0, 0, 0, 0)') continue;
    colors.unshift(color);
    if (!color.startsWith('rgba') && !color.includes('/')) break;
  }
  return colors;
}

export function createContentSnapshot(content, output, onReady) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  let timer = 0, version = 0, destroyed = false;

  async function capture() {
    const current = ++version;
    const { width, height } = output, bounds = output.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const scaleX = width / bounds.width, scaleY = height / bounds.height;
    const layers = await Promise.all([...content.querySelectorAll('img, svg')].map(async element => {
      const rect = element.getBoundingClientRect();
      let x = (rect.left - bounds.left) * scaleX, y = (rect.top - bounds.top) * scaleY;
      let w = rect.width * scaleX, h = rect.height * scaleY;
      try {
        if (element instanceof SVGElement) return { image: await svgToImage(element, w, h), x, y, w, h };
        await element.decode();
      } catch { return null; }
      if (getComputedStyle(element).objectFit === 'contain') {
        const fit = Math.min(w / element.naturalWidth, h / element.naturalHeight);
        x += (w - element.naturalWidth * fit) / 2; y += (h - element.naturalHeight * fit) / 2;
        w = element.naturalWidth * fit; h = element.naturalHeight * fit;
      }
      return { image: element, x, y, w, h };
    }));
    // A newer capture (or teardown) supersedes this one.
    if (destroyed || current !== version) return;
    canvas.width = width; canvas.height = height;
    for (const color of backdropColors(content)) { ctx.fillStyle = color; ctx.fillRect(0, 0, width, height); }
    for (const layer of layers) if (layer) ctx.drawImage(layer.image, layer.x, layer.y, layer.w, layer.h);
    onReady();
  }

  function refresh() {
    if (timer || destroyed) return;
    timer = setTimeout(() => { timer = 0; capture(); }, 60);
  }

  // Selection, hover and focus styles change what the snapshot should show.
  const events = ['pointerover', 'pointerout', 'focusin', 'focusout'];
  for (const name of events) content.addEventListener(name, refresh, { passive: true });
  const mutations = new MutationObserver(refresh);
  mutations.observe(content, { subtree: true, childList: true, characterData: true, attributes: true });
  refresh();

  return {
    canvas,
    refresh,
    destroy() {
      destroyed = true;
      clearTimeout(timer);
      mutations.disconnect();
      for (const name of events) content.removeEventListener(name, refresh);
    },
  };
}
