// Exports the wordmark PNGs for the kit from brand/wordmark*.svg (needs @resvg/resvg-js).
const { Resvg } = require('@resvg/resvg-js');
const fs = require('fs');
const path = require('path');
const [, , outDir] = process.argv;
const root = path.resolve(__dirname, '..');
const light = fs.readFileSync(path.join(root, 'brand/wordmark.svg'), 'utf8');
const dark = fs.readFileSync(path.join(root, 'brand/wordmark-inverse.svg'), 'utf8');
const render = (svg, width, bg) => new Resvg(svg, { fitTo: { mode: 'width', value: width }, background: bg }).render().asPng();
// Padded lockup: logo centred on a solid background, for profile banners and slides.
const padded = (svg, bg, W, H) => {
  const inner = svg.replace(/<\?xml[^>]*>/, '').replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const lw = W * 0.6, lh = lw * 168 / 572;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${bg}"/>` +
    `<svg x="${(W - lw) / 2}" y="${(H - lh) / 2}" width="${lw}" height="${lh}" viewBox="0 0 572 168">${inner}</svg></svg>`;
};
const out = (n, buf) => fs.writeFileSync(path.join(outDir, n), buf);
out('nexivo-logo.svg', light);
out('nexivo-logo-inverse.svg', dark);
out('nexivo-logo-2000px.png', render(light, 2000));
out('nexivo-logo-inverse-2000px.png', render(dark, 2000));
out('nexivo-logo-na-kremove-1920x1080.png', new Resvg(padded(light, '#F7F5EF', 1920, 1080)).render().asPng());
out('nexivo-logo-na-cerne-1920x1080.png', new Resvg(padded(dark, '#0A0A0A', 1920, 1080)).render().asPng());
