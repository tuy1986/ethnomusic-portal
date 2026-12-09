(() => {
  const { records, performers, genres, ethnoses, recordHref } = window.archiveCatalogData;
  const facets = {
    pma: { label: "Экспедиции", search: "Найти экспедицию…", options: {
      7: "ПМА №7", 10: "ПМА №10", 11: "ПМА №11", 8: "ПМА №8", 15: "ПМА №15"
    } },
    performer: {
      label: "Исполнители", search: "Найти исполнителя…",
      options: Object.fromEntries(Object.entries(performers)
        .filter(([key]) => records.some((record) => record.performer === key))
        .map(([key, performer]) => [key, performer.shortName]))
    },
    genre: { label: "Жанр", options: genres },
    ethnos: { label: "Этнос", options: ethnoses }
  };

  const photos = new Set(["gargulgyrgyna", "kalyundziga", "kimonko", "nikolaev", "tevlyankau"]);
  const ornaments = { song: 3, imitation: 4, legend: 5, lullaby: 6, tale: 8 };
  const plural = new Intl.PluralRules("ru");
  const recordCount = (count) => `${count} ${{ one: "запись", few: "записи", many: "записей" }[plural.select(count)]}`;
  const label = (key, value) => facets[key].options[value];
  const normalize = (text) => text.trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
  const search = document.querySelector("#catalog-search");
  const filters = document.querySelector("[data-catalog-facets]");
  const tiles = document.querySelector("[data-catalog-tiles]");
  const rows = document.querySelector("[data-catalog-rows]");
  const count = document.querySelector("[data-catalog-count]");
  const pagination = document.querySelector("[data-catalog-pagination]");
  const empty = document.querySelector("[data-catalog-empty]");
  const table = document.querySelector("[data-catalog-table]");
  const pageSize = 6;
  const selected = Object.fromEntries(Object.keys(facets).map((key) => [key, new Set()]));
  let page = 1;

  function element(tag, className, text) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    if (text) item.textContent = text;
    return item;
  }

  const groups = Object.fromEntries(Object.entries(facets).map(([key, facet]) => {
    const group = element("details", "catalog-facet");
    group.id = `catalog-${key}`;
    group.open = true;
    group.append(element("summary", "", facet.label));
    if (facet.search) {
      const field = element("input", "catalog-facet-search");
      field.type = "search";
      field.placeholder = facet.search;
      field.setAttribute("aria-label", facet.search);
      field.addEventListener("input", () => renderFacet(key));
      group.append(field);
    }
    const chips = element("div", "catalog-chips");
    const options = element("div", "catalog-options");
    const more = element("button", "catalog-more", "Показать ещё");
    more.type = "button";
    more.setAttribute("aria-expanded", "false");
    options.id = `catalog-options-${key}`;
    more.setAttribute("aria-controls", options.id);
    more.addEventListener("click", () => {
      const expanded = more.getAttribute("aria-expanded") === "true";
      more.setAttribute("aria-expanded", String(!expanded));
      more.textContent = expanded ? "Показать ещё" : "Свернуть";
      renderFacet(key);
    });
    group.append(chips, options, more);
    filters.append(group);
    return [key, group];
  }));

  const facetCount = (key, value) => records.filter((record) => record[key] === value).length;

  function renderFacet(key) {
    const group = groups[key];
    const chips = group.querySelector(".catalog-chips");
    const options = group.querySelector(".catalog-options");
    const more = group.querySelector(".catalog-more");
    const field = group.querySelector("input[type=search]");
    const query = normalize(field?.value || "");
    const available = Object.entries(facets[key].options).filter(([, name]) => normalize(name).includes(query));
    const expanded = more.getAttribute("aria-expanded") === "true";
    more.hidden = available.length <= 4 || Boolean(query);

    chips.replaceChildren(...Array.from(selected[key], (value) => {
      const chip = element("button", "catalog-chip", `${label(key, value)} ×`);
      chip.type = "button";
      chip.dataset.value = value;
      chip.setAttribute("aria-label", `Убрать фильтр «${label(key, value)}»`);
      chip.addEventListener("click", () => toggleFilter(key, value));
      return chip;
    }));

    const visible = available.filter(([value], index) => expanded || query || index < 4 || selected[key].has(value));
    options.replaceChildren(...visible.map(([value, name]) => {
      const option = element("label", "catalog-option");
      const checkbox = element("input");
      checkbox.type = "checkbox";
      checkbox.value = value;
      checkbox.checked = selected[key].has(value);
      checkbox.addEventListener("change", () => toggleFilter(key, value));
      option.append(checkbox, element("span", "", name), element("small", "", `(${facetCount(key, value)})`));
      return option;
    }));
    if (!visible.length) options.append(element("p", "catalog-facet-empty", "Совпадений нет"));
  }

  function readUrl() {
    const params = new URLSearchParams(location.search);
    for (const key of Object.keys(facets)) {
      selected[key] = new Set(params.getAll(key).filter((value) => Object.hasOwn(facets[key].options, value)));
    }
    search.value = params.get("q") || "";
    page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  }

  function saveUrl() {
    const url = new URL(location.href);
    for (const [key, values] of Object.entries(selected)) {
      url.searchParams.delete(key);
      values.forEach((value) => url.searchParams.append(key, value));
    }
    url.searchParams.delete("q");
    url.searchParams.delete("page");
    if (search.value.trim()) url.searchParams.set("q", search.value.trim());
    if (page > 1) url.searchParams.set("page", page);
    history.replaceState(null, "", url);
  }

  function toggleFilter(key, value) {
    const values = selected[key];
    if (values.has(value)) values.delete(value);
    else values.add(value);
    page = 1;
    renderFacet(key);
    renderRecords();
    saveUrl();
    const group = groups[key];
    const controls = group.querySelectorAll("input[type=checkbox], .catalog-chip");
    Array.from(controls).find((control) => (control.value || control.dataset.value) === value)?.focus();
  }

  function makeRow(record, index) {
    const row = element("tr");
    row.append(element("td", "catalog-rank", String(index + 1).padStart(2, "0")));
    const name = element("td", "catalog-name");
    const photo = record.photo || record.performer;
    const image = element("img");
    image.src = photos.has(photo)
      ? `public/archive/performer-${photo}.jpg`
      : `public/archive/ornaments/ornament-${ornaments[record.genre]}.png`;
    image.alt = "";
    image.loading = "lazy";
    const nameCopy = element("div");
    const title = element("a", "", record.title);
    title.href = recordHref(record);
    nameCopy.append(title);
    const meta = [label("pma", record.pma), record.place, record.year].filter(Boolean).join(" · ");
    if (meta) nameCopy.append(element("small", "", meta));
    const nameLayout = element("div");
    nameLayout.append(image, nameCopy);
    name.append(nameLayout);
    const taxonomy = element("td", "catalog-taxonomy");
    for (const key of ["genre", "ethnos"]) {
      const tag = element("a", "", label(key, record[key]));
      tag.href = `?${new URLSearchParams({ [key]: record[key] })}`;
      taxonomy.append(tag);
    }
    const performer = element("td");
    const performerLink = element("a", "catalog-performer-link", performers[record.performer].shortName);
    performerLink.href = `performer.html?name=${record.performer}`;
    performer.append(performerLink);
    row.append(name, performer, taxonomy, element("td", "catalog-duration", record.duration));
    return row;
  }

  function renderRecords() {
    const query = normalize(search.value);
    const matching = records.filter((record) => {
      const matchesFilters = Object.entries(selected).every(([key, values]) => !values.size || values.has(record[key]));
      const searchable = [record.title, record.place, record.year, ...Object.keys(facets).map((key) => label(key, record[key]))];
      return matchesFilters && normalize(searchable.filter(Boolean).join(" ")).includes(query);
    });
    const hasFilters = Boolean(query) || Object.values(selected).some((values) => values.size > 0);
    const limit = hasFilters ? pageSize : Math.max(1, matching.length);
    const pages = Math.max(1, Math.ceil(matching.length / limit));
    page = Math.min(page, pages);
    const start = (page - 1) * limit;
    rows.replaceChildren(...matching.slice(start, start + limit).map((record, index) => makeRow(record, start + index)));
    count.textContent = `Найдено ${recordCount(matching.length)}`;
    table.hidden = !matching.length;
    empty.hidden = Boolean(matching.length);
    pagination.hidden = pages === 1;
    pagination.replaceChildren(...Array.from({ length: pages }, (_, index) => {
      const target = index + 1;
      const button = element("button", "", String(target));
      button.type = "button";
      button.setAttribute("aria-label", `Страница ${target}`);
      if (target === page) button.setAttribute("aria-current", "page");
      button.addEventListener("click", () => {
        page = target;
        renderRecords();
        saveUrl();
        pagination.querySelector('[aria-current="page"]').focus();
      });
      return button;
    }));
  }

  for (const [key, value] of [["genre", "song"], ["genre", "legend"], ["genre", "lullaby"], ["genre", "tale"], ["pma", "10"]]) {
    const tile = element("a", `catalog-tile catalog-tile-${key === "pma" ? "expedition" : value}`);
    tile.href = `?${key}=${value}`;
    if (key === "pma") tile.append(element("small", "", "Экспедиция"));
    tile.append(element("strong", "", label(key, value)), element("small", "", recordCount(facetCount(key, value))));
    tiles.append(tile);
  }

  search.addEventListener("input", () => {
    page = 1;
    renderRecords();
    saveUrl();
  });
  document.querySelector("[data-catalog-reset]").addEventListener("click", () => {
    Object.values(selected).forEach((values) => values.clear());
    filters.querySelectorAll("input[type=search]").forEach((field) => { field.value = ""; });
    search.value = "";
    page = 1;
    Object.keys(facets).forEach(renderFacet);
    renderRecords();
    saveUrl();
  });
  function restore() {
    readUrl();
    Object.keys(facets).forEach(renderFacet);
    renderRecords();
  }
  window.addEventListener("popstate", restore);
  restore();
  if (matchMedia("(max-width: 670px)").matches) {
    for (const [key, group] of Object.entries(groups)) {
      group.open = selected[key].size > 0 || location.hash === `#${group.id}`;
    }
  }
})();
