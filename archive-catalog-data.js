(() => {
  const performers = {
    gargulgyrgyna: {
      name: "Гаргульгыргына Анна Сергеевна", shortName: "Гаргульгыргына А. С.", portrait: true,
      nameLines: ["Гаргульгыргына", "Анна Сергеевна"],
      byline: "1981 г.р., чукчанка",
      biography: "Знаток традиционной музыкальной культуры чукчей.\nСотрудница отдела традиционной культуры городского Дома народного творчества.",
      sampleTitles: ["Песня бабушки. Под аккомпанемент бубна-ярар", "Песня дяди", "Песня отца", "Песня старшего брата"]
    },
    vykvyr: { name: "Выквырагтыргыргына Л. С.", shortName: "Выквырагтыргыргына Л. С." },
    kalyundziga: { name: "Кялундзига П. Ф.", shortName: "Кялундзига П. Ф.", portrait: true },
    nikolaev: { name: "Николаев Егор Иосифович", shortName: "Николаев Е. И.", portrait: true },
    kimonko: { name: "Кимонко Ингили Батович", shortName: "Кимонко И. Б.", portrait: true },
    tevlyankau: { name: "Тевлянкау Елена Михайловна", shortName: "Тевлянкау Е. М.", portrait: true },
    gotovtseva: { name: "Готовцева Анна Егоровна", shortName: "Готовцева А. Е." },
    dylken: { name: "Обрядовый коллектив «Дылкэн»", shortName: "Коллектив «Дылкэн»" },
    yokhoryo: { name: "Н. П. Колодезникова, М. И. Егорова, Л. И. Лыскаева", shortName: "Колодезникова, Егорова, Лыскаева" }
  };
  const genres = { song: "Песня", imitation: "Звукоподражание", legend: "Предание", lullaby: "Колыбельная", tale: "Сказание" };
  const ethnoses = { nanai: "Нанайцы", chukchi: "Чукчи", evenki: "Эвенки", sakha: "Якуты (Саха)" };

  // Sample metadata for the prototype. The first three titles come from the design.
  const records = [
    { id: "father-in-law-song", title: "Песня отца мужа", performer: "gargulgyrgyna", genre: "song", ethnos: "sakha", pma: "10", place: "с. Тюбяй", year: "1987", duration: "05:24" },
    { id: "bird-imitation", title: "Подражание голосу птички", performer: "vykvyr", genre: "imitation", ethnos: "evenki", pma: "10", place: "с. Тюбяй", year: "1987", duration: "07:23" },
    { id: "kakalia-pipe", title: "Наигрыш на трубе из полой травы какалии", performer: "kalyundziga", genre: "song", ethnos: "sakha", pma: "10", place: "с. Тюбяй", year: "1987", duration: "02:35 / 04:11" },
    { id: "family-legend", title: "Предание о происхождении рода", performer: "kimonko", genre: "legend", ethnos: "nanai", pma: "7", duration: "04:18" },
    { id: "lullaby", title: "Колыбельная песня", performer: "tevlyankau", genre: "lullaby", ethnos: "chukchi", pma: "11", duration: "02:46" },
    { id: "journey-tale", title: "Сказание о путешествии", performer: "kalyundziga", genre: "tale", ethnos: "nanai", pma: "8", duration: "06:12" },
    { id: "sea-tale", title: "Сказание о море", performer: "gargulgyrgyna", genre: "tale", ethnos: "chukchi", pma: "15", duration: "08:16" },
    { id: "grandmother-song", title: "Эбэм ырыата (Песня бабушки)", performer: "gotovtseva", genre: "song", ethnos: "evenki", year: "2014", place: "Республика Саха (Якутия)", duration: "00:05", track: 0 },
    { id: "reindeer-call", title: "Табаны ыҥырыы (Зов оленя)", performer: "nikolaev", genre: "imitation", ethnos: "sakha", year: "2014", place: "Республика Саха (Якутия)", duration: "00:18", track: 2 }
  ];
  const profileSamples = performers.gargulgyrgyna.sampleTitles.map((title, index) => ({
    id: `chukchi-personal-song-${index + 1}`, title, performer: "gargulgyrgyna", ethnos: "chukchi",
    genre: "Личная песня", expedition: "ПМ КЭ Чукотский автономный округ", details: "Полевой дневник, CD, кассета"
  }));

  function recordHref(record) {
    return `phonogram.html?${new URLSearchParams({record: record.id})}`;
  }

  window.archiveCatalogData = { performers, genres, ethnoses, records, profileSamples, recordHref };
})();
