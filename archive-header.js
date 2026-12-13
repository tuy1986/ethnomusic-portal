(() => {
  const header = document.querySelector("[data-archive-section]");
  if (!header) return;

  const routes = [
    ["home", "phonogram-archive.html", "Главная"],
    ["performers", "performers.html", "Исполнители"],
    ["catalog", "phonogram-catalog.html", "Каталог"],
    ["expeditions", "expeditions.html", "Экспедиции"],
    ["about", "archive-about.html", "Об архиве"]
  ];
  const currentPath = location.pathname.split("/").pop();
  const logo = header.dataset.archiveSection === "home" ? "logo-white.png" : "logo-color.png";
  const items = routes.map(([section, href, label]) => {
    const active = section === header.dataset.archiveSection;
    const current = active ? ` aria-current="${href === currentPath ? "page" : "true"}"` : "";
    return `<a href="${href}"${current}>${label}</a>`;
  }).join("");

  header.innerHTML = `
    <div class="archive-site-header-inner">
      <div class="archive-site-identity">
        <a class="archive-site-return" href="portal-prototype.html" aria-label="Вернуться на главную страницу портала">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>
        </a>
        <a class="archive-site-brand" href="phonogram-archive.html">
          <img src="public/museum/${logo}" alt="" width="50" height="50">
          <span>Электронный<br>фонограммархив</span>
        </a>
      </div>
      <nav aria-label="Навигация фонограммархива">${items}</nav>
    </div>
  `;
})();
