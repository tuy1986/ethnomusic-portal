(() => {
  const toggle = document.getElementById("menuToggle");
  const menu = document.getElementById("mobile-navigation");
  if (!toggle || !menu) return;

  function setMenu(open) {
    toggle.classList.toggle("isOpen", open);
    menu.classList.toggle("isOpen", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
  }

  toggle.addEventListener("click", () => setMenu(!menu.classList.contains("isOpen")));
  menu.addEventListener("click", event => {
    if (event.target.closest("a")) setMenu(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !menu.classList.contains("isOpen")) return;
    setMenu(false);
    toggle.focus();
  });
})();
