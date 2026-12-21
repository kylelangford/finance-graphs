import { expect, it } from 'vitest';
import { formatMarkdown } from './formatMarkdown';

it('escapes HTML in the input', () => {
  const el = document.createElement('div');
  el.innerHTML = formatMarkdown('## <img src=x onerror=alert(1)>\n- <script>x</script>\n<b onclick="x">hi</b>');
  expect(el.querySelector('img, script, b')).toBeNull();
  expect(el.textContent).toContain('<img src=x onerror=alert(1)>');
});

it('still formats markdown', () => {
  const html = formatMarkdown('## Title\n- **Food** & drink');
  expect(html).toContain('>Title</h2>');
  expect(html).toContain('<strong class="font-semibold">Food</strong> &amp; drink</li>');
});
