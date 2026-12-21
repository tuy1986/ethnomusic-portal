// Archive navigation is rendered by a deferred script.
document.addEventListener("DOMContentLoaded", () => {
  const menus = document.querySelectorAll(".desktopNav, .mobileNav, .desktop-nav, .mobile-nav, .archive-site-header nav");
  for (const menu of menus) {
    const link = document.createElement("a");
    link.className = "portalSearch";
    link.href = "https://194-226-126-176.sslip.io/login";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = "Интеллектуальный поиск · Требуется авторизация · В новой вкладке";
    link.setAttribute("aria-label", link.title);
    link.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
      <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
    </svg><span>Интеллектуальный поиск</span>`;
    menu.append(link);
  }
});
