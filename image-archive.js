(() => {
  const photos = [
    { title: "Сибирский пейзаж", src: "public/hero-poster.jpg", category: ["expeditions"], caption: "Пейзаж из заставки портала. Используется здесь как иллюстрация к разделу экспедиций.", related: ["Экспедиции в научном каталоге", "science.html?type=expedition"] },
    { title: "Гаргульгыргына Анна Сергеевна", src: "public/archive/performer-gargulgyrgyna.jpg", category: ["performers"], caption: "Портрет из фонограммархива.", related: ["Страница исполнительницы", "performer.html?name=gargulgyrgyna"] },
    { title: "Кимонко Ингили Батович", src: "public/archive/performer-kimonko.jpg", category: ["performers"], caption: "Портрет из фонограммархива.", related: ["Страница исполнителя", "performer.html?name=kimonko"] },
    { title: "Николаев Егор Иосифович", src: "public/archive/performer-nikolaev.jpg", category: ["performers"], caption: "Портрет из фонограммархива.", related: ["Страница исполнителя", "performer.html?name=nikolaev"] },
    { title: "Тевлянкау Елена Михайловна", src: "public/archive/performer-tevlyankau.jpg", category: ["performers"], caption: "Фотография из фонограммархива.", related: ["Страница исполнительницы", "performer.html?name=tevlyankau"] },
    { title: "Исполнитель с мембранофоном", src: "public/museum/gallery-1.jpg", category: ["instruments"], caption: "Фотография из галереи музея музыкальных инструментов.", related: ["Мембранофоны в музее", "membranofony.html"] },
    { title: "Исполнитель с большим бубном", src: "public/museum/gallery-2.jpg", category: ["performers","instruments"], caption: "Фотография из галереи музея музыкальных инструментов.", related: ["Мембранофоны в музее", "membranofony.html"] },
    { title: "Исполнитель с духовым инструментом", src: "public/museum/gallery-3.jpg", category: ["performers","instruments"], caption: "Фотография из галереи музея музыкальных инструментов.", related: ["Музей музыкальных инструментов", "museum-prototype.html"] },
    { title: "Юрий Ильич Шейкин", src: "public/sheykin-archive.jpg", category: ["lab"], caption: "Фотография из материалов о научной школе.", related: ["Научная школа", "scientific-school.html"] }
  ];
  const categories = { all:"Все изображения", expeditions:"Экспедиции", performers:"Исполнители", instruments:"Инструменты", lab:"Лаборатория" };
  const get = id => document.getElementById(id);
  const tabs = get("image-categories");
  const gallery = get("image-grid");
  const viewer = get("image-viewer");
  const query = get("image-query");
  const normalize = text => text.normalize("NFC").toLocaleLowerCase("ru").replaceAll("ё", "е");
  const requested = new URLSearchParams(location.search).get("category");
  let category = Object.hasOwn(categories, requested) ? requested : "all";
  let filtered = [];
  let current = 0;
  let trigger;

  function show(index) {
    if (index < 0 || index >= filtered.length) return;
    current = index;
    const entry = filtered[current];
    get("image-viewer-title").textContent = entry.title;
    const photo = get("image-viewer-photo");
    photo.src = entry.src;
    photo.alt = entry.title;
    const link = document.createElement("a");
    link.textContent = entry.related[0];
    link.href = entry.related[1];
    get("image-viewer-caption").replaceChildren(entry.caption, " ", link);
    get("image-original").href = entry.src;
    get("image-prev").disabled = current === 0;
    get("image-next").disabled = current === filtered.length - 1;
  }

  function render() {
    const text = normalize(query.value.trim());
    filtered = photos.filter(photo => (category === "all" || photo.category.includes(category)) &&
      normalize(`${photo.title} ${photo.caption} ${photo.category.map(key => categories[key]).join(" ")}`).includes(text));
    get("image-count").textContent = filtered.length ? `Найдено изображений: ${filtered.length}` : "Изображения не найдены.";
    gallery.replaceChildren(...filtered.map((entry,index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "image-archive-card";
      const image = document.createElement("img");
      image.src = entry.src;
      image.alt = "";
      image.loading = "lazy";
      const label = document.createElement("strong");
      label.textContent = entry.title;
      button.append(image, label);
      button.addEventListener("click", () => {
        trigger = button;
        show(index);
        viewer.showModal();
      });
      return button;
    }));
    for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab.dataset.category === category));
  }

  for (const [key,label] of Object.entries(categories)) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.category = key;
    button.textContent = label;
    button.addEventListener("click", () => {
      category = key;
      const url = new URL(location.href);
      if (key === "all") url.searchParams.delete("category");
      else url.searchParams.set("category", key);
      history.replaceState(null, "", url);
      render();
    });
    tabs.append(button);
  }
  get("image-search").addEventListener("submit", event => event.preventDefault());
  query.addEventListener("input", render);
  get("image-prev").addEventListener("click", () => show(current - 1));
  get("image-next").addEventListener("click", () => show(current + 1));
  viewer.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft") show(current - 1);
    if (event.key === "ArrowRight") show(current + 1);
  });
  viewer.addEventListener("close", () => trigger?.focus());
  render();
})();
