// Tema de color de este equipo: Aqua, Arena o Negro. No aplica al negocio de licor.
window.Tema = (() => {
  const CLAVE = 'oken_color';
  const TEMAS = [['aqua', 'Aqua', '#0d9373', '#eef5f3'], ['arena', 'Arena', '#c9501f', '#f5f1ea'], ['negro', 'Negro', '#13151c', '']];
  const actual = () => document.documentElement.dataset.tema || 'aqua';
  const disponible = () => document.body.dataset.businessTemplate !== 'liquor';
  const fondo = () => disponible() && TEMAS.find(t => t[0] === actual())?.[3] || '';
  const barra = () => {
    const m = document.querySelector('meta[name="theme-color"]');
    if (!m || document.documentElement.dataset.theme === 'dark') return;
    // En el teléfono la barra del sistema lleva el acento, igual que la cabecera.
    const acento = disponible() && document.documentElement.classList.contains('movil') && { aqua: '#0d8266', arena: '#b9431d', negro: '#13151c' }[actual()];
    m.content = acento || fondo() || (window.OkenMovil?.activa ? '#f4f6fb' : '#F5F5F5');
  };
  const botones = () => !disponible() ? '' : '<div class="tema-opciones" role="group" aria-label="Tema de color">' + TEMAS.map(([k, n, c]) =>
    `<button type="button" data-tema-opcion="${k}" aria-pressed="${actual() === k}" onclick="Tema.poner('${k}')"><i style="background:${c}"></i>${n}</button>`).join('') + '</div>';
  function poner(k) {
    if (!TEMAS.some(t => t[0] === k)) return;
    document.documentElement.dataset.tema = k;
    try { localStorage.setItem(CLAVE, k); } catch (e) {}
    document.querySelectorAll('[data-tema-opcion]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.temaOpcion === k)));
    barra();
  }
  barra();
  return { poner, botones, actual, barra };
})();
