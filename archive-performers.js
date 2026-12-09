(() => {
  const { performers } = window.archiveCatalogData;
  const cardDetails = {
    gotovtseva: ["Эвенки · 2 фонограммы", "Исполнительница песенной традиции."],
    nikolaev: ["Саха · 1 фонограмма", "Исполнитель звукоподражательной традиции."],
    dylken: ["Эвенки · 1 фонограмма", "Коллективное исполнение обрядовой песни."],
    yokhoryo: ["Эвенки · 1 фонограмма", "Коллективное исполнение кругового танца."]
  };
  const collator = new Intl.Collator("ru");
  const plural = new Intl.PluralRules("ru");
  const words = { one: "исполнитель", few: "исполнителя", many: "исполнителей" };
  const search = document.querySelector("#performers-search");
  const alphabet = document.querySelector("[data-performers-letters]");
  const grid = document.querySelector("[data-performers-grid]");
  const template = document.querySelector("#performer-card-template");
  const count = document.querySelector("[data-performers-count]");
  const empty = document.querySelector("[data-performers-empty]");
  const normalize = (value) => value.toLocaleLowerCase("ru").replaceAll("ё", "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  let selected = "";

  const entries = Object.entries(performers)
    .map(([id, person]) => ({ id, ...person, sortName: id === "dylken" ? "Дылкэн" : person.shortName }))
    .sort((a, b) => collator.compare(a.sortName, b.sortName))
    .map((person) => {
      const letter = Array.from(person.sortName)[0].toLocaleUpperCase("ru");
      const card = template.content.firstElementChild.cloneNode(true);
      card.href = `performer.html?name=${encodeURIComponent(person.id)}`;
      card.querySelector("h3").textContent = person.name;
      if (cardDetails[person.id]) {
        const metadata = card.querySelector("small");
        const description = card.querySelector("p");
        [metadata.textContent, description.textContent] = cardDetails[person.id];
        metadata.hidden = false;
        description.hidden = false;
      }
      const avatar = card.querySelector(".directory-avatar");
      avatar.textContent = letter;
      if (person.portrait) {
        const photo = document.createElement("img");
        photo.alt = "";
        photo.width = 72;
        photo.height = 72;
        photo.loading = "lazy";
        photo.addEventListener("error", () => photo.remove(), { once: true });
        photo.src = `public/archive/performer-${person.id}.jpg`;
        avatar.append(photo);
      }
      grid.append(card);
      return { card, letter, searchText: normalize(`${person.name} ${person.shortName} ${person.sortName}`) };
    });

  function render() {
    const tokens = normalize(search.value).split(" ").filter(Boolean);
    let visible = 0;
    for (const { card, letter, searchText } of entries) {
      const matches = (!selected || selected === letter) && tokens.every((word) => searchText.includes(word));
      card.hidden = !matches;
      if (matches) visible += 1;
    }
    count.textContent = `${visible} ${words[plural.select(visible)]}`;
    empty.hidden = visible > 0;
  }

  for (const letter of ["", ...new Set(entries.map(({ letter }) => letter))]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = letter || "Все";
    button.setAttribute("aria-pressed", String(!letter));
    if (letter) button.setAttribute("aria-label", `Исполнители на букву ${letter}`);
    button.addEventListener("click", () => {
      alphabet.querySelector('[aria-pressed="true"]').setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      selected = letter;
      render();
    });
    alphabet.append(button);
  }

  search.addEventListener("input", render);
  render();
})();
