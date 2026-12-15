export function log(line) {
  console.log(line);
  const el = document.getElementById('log');
  if (el) el.textContent += line + '\n';
}
