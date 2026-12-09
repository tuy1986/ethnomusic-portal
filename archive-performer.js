(() => {
  const { performers, records, genres, ethnoses, profileSamples, recordHref } = window.archiveCatalogData;
  const recordCount = new Intl.PluralRules("ru");
  const countLabel = { one: "фонограмма", few: "фонограммы", many: "фонограмм" };

  function create(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function durationLabel(seconds) {
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  }

  window.renderArchivePerformer = (tracks) => {
    const name = new URLSearchParams(location.search).get("name") || "gotovtseva";
    const profile = Object.hasOwn(performers, name) ? performers[name] : null;
    const heading = document.querySelector("#performer-name");
    const summary = document.querySelector("[data-profile-summary]");
    summary.hidden = false;

    if (!profile) {
      heading.textContent = "Исполнитель не найден";
      summary.textContent = "Выберите исполнителя в указателе или вернитесь в каталог.";
      return;
    }

    if (profile.nameLines) {
      heading.replaceChildren(
        create("span", profile.nameLines[0], "performer-surname"),
        document.createTextNode(" "),
        create("span", profile.nameLines[1])
      );
    } else {
      heading.textContent = profile.name;
    }
    document.title = `${profile.name} — Фонограммархив`;
    const biography = document.querySelector("[data-profile-bio]");
    if (profile.biography) {
      biography.textContent = profile.biography;
      biography.hidden = false;
    }
    const portrait = document.querySelector("[data-profile-portrait]");
    if (profile.portrait) {
      const photo = create("img");
      photo.src = `public/archive/performer-${name}.jpg`;
      photo.alt = profile.name;
      portrait.append(photo);
      portrait.hidden = false;
    }

    const catalogRecords = records.filter((record) => record.performer === name);
    const audioRecords = tracks.flatMap((track, index) => track.performerId === name ? [{
      ...track, index, duration: durationLabel(track.duration),
      href: index === 0 ? "phonogram.html" : `phonogram.html?track=${index}`
    }] : []);
    const samples = catalogRecords.filter((record) => !audioRecords.some((track) => track.title === record.title));
    const layoutSamples = profileSamples.filter((record) => record.performer === name);
    const entries = [...audioRecords, ...(layoutSamples.length ? layoutSamples : samples)];
    summary.textContent = profile.byline || `${entries.length} ${countLabel[recordCount.select(entries.length)]}`;

    const catalogLink = document.querySelector("[data-profile-catalog]");
    if (catalogRecords.length) {
      catalogLink.href = `phonogram-catalog.html?performer=${name}`;
      catalogLink.hidden = false;
    }
    const actions = document.querySelector("[data-profile-actions]");
    actions.hidden = !entries.length;
    if (audioRecords.length) {
      document.body.dataset.initialTrack = String(audioRecords[0].index);
      document.querySelector("[data-current-play]").hidden = false;
    } else {
      document.querySelector("[data-profile-record-link]").hidden = false;
    }
    document.querySelector(".performer-profile-records").hidden = false;
    const note = document.querySelector("[data-profile-samples]");
    if (layoutSamples.length || samples.length) {
      note.textContent = layoutSamples.length
        ? "Названия и сведения из макета. Аудиофрагменты и ссылки на архивные материалы пока недоступны."
        : "Включены демонстрационные записи.";
      note.hidden = false;
    }

    const rows = document.querySelector("[data-profile-records]");
    entries.forEach((record) => {
      const row = create("tr");
      const nameCell = create("td");
      const copy = create("div", "", "performer-record-name");
      const title = create("a", record.title);
      title.href = record.href || recordHref(record);
      if (record.index !== undefined) {
        const play = create("button", "", "record-play");
        play.type = "button";
        play.dataset.trackPlay = String(record.index);
        copy.append(play);
      }
      copy.append(title);
      nameCell.append(copy);
      const expedition = create("td");
      if (record.pma) {
        const link = create("a", `ПМА №${record.pma}`);
        link.href = `expedition.html?pma=${record.pma}`;
        expedition.append(link);
      } else {
        expedition.textContent = record.expedition || record.place || "—";
      }
      const genre = create("td");
      if (Object.hasOwn(genres, record.genre)) {
        const link = create("a", genres[record.genre]);
        link.href = `phonogram-catalog.html?genre=${record.genre}`;
        genre.append(link);
      } else {
        genre.textContent = record.genre;
      }
      const details = [record.details, ethnoses[record.ethnos] || record.ethnos, record.year, record.duration].filter(Boolean).join(" · ");
      row.append(nameCell, expedition, genre, create("td", details || "—"));
      rows.append(row);
    });
  };
})();
