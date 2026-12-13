(() => {
  const { performers, records, genres, ethnoses, profileSamples, recordHref } = window.archiveCatalogData;
  const params = new URLSearchParams(location.search);
  const get = (name) => document.querySelector(`[data-phonogram-${name}]`);

  function makeLink(href, label) {
    const link = document.createElement("a");
    link.href = href;
    link.textContent = label;
    return link;
  }

  function durationLabel(value) {
    return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;
  }

  function keyFor(options, label) {
    return Object.keys(options).find((key) => options[key] === label) || label;
  }

  function fromTrack(track, index) {
    return {
      track: index, title: track.title, performer: track.performerId, genre: keyFor(genres, track.genre),
      ethnos: track.ethnos === "Саха" ? "sakha" : keyFor(ethnoses, track.ethnos),
      place: track.place, year: track.year, duration: durationLabel(track.duration)
    };
  }

  function filterLink(key, value, labels) {
    if (!Object.hasOwn(labels, value)) return document.createTextNode(value);
    return makeLink(`phonogram-catalog.html?${new URLSearchParams({ [key]: value })}`, labels[value]);
  }

  window.renderArchiveRecord = (tracks) => {
    const entries = [...records, ...profileSamples];
    const trackParam = params.get("track") ?? "0";
    const trackIndex = /^\d+$/.test(trackParam) ? Number(trackParam) : -1;
    const record = params.has("record")
      ? entries.find((entry) => entry.id === params.get("record"))
      : entries.find((entry) => entry.track === trackIndex) || (tracks[trackIndex] && fromTrack(tracks[trackIndex], trackIndex));
    const heading = document.querySelector("#phonogram-title");
    const note = get("note");

    if (!record) {
      heading.textContent = "Запись не найдена";
      note.textContent = "Выберите другую запись в каталоге.";
      note.hidden = false;
      return;
    }

    const performer = performers[record.performer];
    const track = tracks[record.track];
    const performerHref = `performer.html?name=${record.performer}`;
    const performerLink = get("performer");
    const equalizer = get("equalizer");
    const wave = equalizer.querySelector(".phonogram-wave");
    for (let index = 0; index < 33; index += 1) {
      const bar = document.createElement("i");
      const envelope = Math.sin(Math.PI * index / 32);
      const height = 8 + envelope * (27 + 47 * Math.abs(Math.sin(index * .69)));
      bar.style.setProperty("--bar-height", `${height}%`);
      bar.style.setProperty("--bar-phase", `${-index * 53}ms`);
      bar.style.setProperty("--bar-period", `${690 + index % 6 * 92}ms`);
      wave.append(bar);
    }
    equalizer.hidden = false;

    heading.textContent = record.title;
    document.title = `${record.title} — Фонограммархив`;
    performerLink.href = performerHref;
    performerLink.textContent = performer.name;
    performerLink.hidden = false;

    const tags = get("tags");
    if (!track) {
      const tag = document.createElement("span");
      tag.textContent = "Демонстрационная запись";
      tags.append(tag);
      tags.hidden = false;
    }

    const caption = get("caption");
    caption.textContent = [record.place || record.expedition, record.year, record.duration].filter(Boolean).join(" · ");
    caption.hidden = !caption.textContent;

    if (track) {
      const player = get("player");
      const audio = player.querySelector("audio");
      audio.addEventListener("playing", () => equalizer.classList.add("is-playing"));
      for (const event of ["pause", "waiting", "ended", "error"]) {
        audio.addEventListener(event, () => equalizer.classList.remove("is-playing"));
      }
      audio.src = track.src;
      audio.addEventListener("error", () => {
        note.textContent = "Аудио не загрузилось. Попробуйте открыть файл в исходном архиве.";
        note.append(" ", makeLink(track.src, "Открыть аудиофайл"));
        note.hidden = false;
      });
      player.hidden = false;
    } else {
      note.textContent = "Аудиофайл для этой записи пока недоступен.";
      note.hidden = false;
    }

    const facts = [
      ["Исполнитель", makeLink(performerHref, performer.name)],
      ["Жанр", record.genre && filterLink("genre", record.genre, genres)],
      ["Этнос", record.ethnos && filterLink("ethnos", record.ethnos, ethnoses)],
      ["Экспедиция", record.pma ? makeLink(`expedition.html?pma=${record.pma}`, `ПМА №${record.pma}`) : record.expedition],
      ["Место записи", record.place], ["Год записи", record.year], ["Длительность", record.duration],
      ["Архивные материалы", record.details]
    ];
    const list = get("facts");
    for (const [label, value] of facts) {
      if (!value) continue;
      const group = document.createElement("div");
      const term = document.createElement("dt");
      const description = document.createElement("dd");
      term.textContent = label;
      description.append(value);
      group.append(term, description);
      list.append(group);
    }
    list.closest("section").hidden = false;

    const related = get("related");
    const extraTracks = tracks.flatMap((other, index) =>
      entries.some((entry) => entry.track === index) ? [] : [fromTrack(other, index)]
    );
    const candidates = [...entries, ...extraTracks].filter((other) => other.title !== record.title);
    const samePerformer = candidates.filter((other) => other.performer === record.performer);
    const sameGenre = candidates.filter((other) => other.genre === record.genre && other.performer !== record.performer);
    for (const other of [...samePerformer, ...sameGenre].slice(0, 3)) {
      const item = document.createElement("li");
      const link = makeLink(other.id ? recordHref(other) : `phonogram.html?track=${other.track}`, other.title);
      const caption = document.createElement("small");
      caption.textContent = performers[other.performer].name;
      item.append(link, caption);
      related.append(item);
    }
    related.closest("section").hidden = !related.childElementCount;
  };
})();
