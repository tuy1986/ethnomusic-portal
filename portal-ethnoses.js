(() => {
  const groups = window.portalEthnosGroups;
  const peoples = [
    { label:"Нганасаны", group:"samoyedic" },
    { label:"Эвенки", group:"tungusic-siberia", audio:"evenki", research:"evenki" },
    { label:"Нанайцы", group:"tungus-manchu", audio:"nanai" },
    { label:"Якуты (саха)", group:"north-turkic", audio:"sakha", research:"sakha" },
    { label:"Чукчи", group:"paleo-ne", audio:"chukchi", research:"chukchi" }
  ];
  const directory = document.getElementById("ethnos-people");
  const tabs = document.getElementById("ethnos-groups");
  const details = document.getElementById("ethnos-selected");
  const requested = new URLSearchParams(location.search).get("group");
  let active = groups.find(group => group.id === requested) || groups[1];

  function link(url, title) {
    const a = document.createElement("a");
    a.href = url;
    a.textContent = title;
    return a;
  }

  function mapUrl(id) {
    return `portal-prototype.html?ethnos=${encodeURIComponent(id)}#map`;
  }

  function makeCard(person) {
    const card = document.createElement("article");
    card.className = "ethnos-person";
    const title = document.createElement("h3");
    title.textContent = person.label;
    const links = document.createElement("div");
    links.className = "ethnos-links";
    links.append(link(mapUrl(person.group),"На карте"));
    if (person.audio) links.append(link(`phonogram-catalog.html?ethnos=${person.audio}`,"Фонограммы"));
    if (person.research) links.append(link(`science.html?people=${person.research}`,"Исследования"));
    card.append(title, links);
    return card;
  }

  function render() {
    const heading = document.createElement("h3");
    heading.textContent = active.label;
    const clicks = document.createElement("div");
    clicks.className = "ethnos-links";
    clicks.append(link(mapUrl(active.id),"Открыть группу на карте →"));
    const matches = peoples.filter(person => person.group === active.id);
    const cards = document.createElement("div");
    cards.className = "portal-section-grid";
    cards.append(...matches.map(makeCard));
    details.replaceChildren(heading, clicks);
    if (matches.length) details.append(cards);
    for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab.dataset.group === active.id));
  }

  directory.append(...peoples.map(makeCard));
  for (const group of groups) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.group = group.id;
    button.textContent = group.short;
    button.setAttribute("aria-label", group.label);
    button.addEventListener("click", () => {
      active = group;
      const url = new URL(location.href);
      url.searchParams.set("group", group.id);
      history.replaceState(null, "", url);
      render();
    });
    tabs.append(button);
  }
  render();
  if (requested && active.id === requested) details.scrollIntoView({ block:"nearest", behavior:"instant" });
})();
