const express = require("express");
const bodyParser = require("body-parser");
const swe = require("swisseph");

const app = express();
app.use(bodyParser.json());

// set Swiss Ephemeris path
swe.swe_set_ephe_path(__dirname + "/ephe");

// Zodiac signs
const SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"
];

// Nakshatras
const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
  "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta",
  "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"
];

// Planets (Grahas)
const PLANETS = [
  { name: "Sun", id: swe.SE_SUN },
  { name: "Moon", id: swe.SE_MOON },
  { name: "Mars", id: swe.SE_MARS },
  { name: "Mercury", id: swe.SE_MERCURY },
  { name: "Jupiter", id: swe.SE_JUPITER },
  { name: "Venus", id: swe.SE_VENUS },
  { name: "Saturn", id: swe.SE_SATURN },
  { name: "Rahu", id: swe.SE_TRUE_NODE }, // Rahu
  { name: "Ketu", id: swe.SE_TRUE_NODE }  // Ketu = opposite of Rahu
];

// Utils
function getZodiacSign(longitude) {
  return SIGNS[Math.floor(longitude / 30)];
}

function getNakshatra(longitude) {
  const nakIndex = Math.floor(longitude / (360 / 27));
  return NAKSHATRAS[nakIndex];
}

function getNavamsa(longitude) {
  const signIndex = Math.floor(longitude / 30);
  const posInSign = longitude % 30;
  const navIndex = Math.floor(posInSign / (30 / 9));
  return `Navamsa ${navIndex + 1} of ${SIGNS[signIndex]}`;
}

// Generic Varga calculation
function getVargaSign(longitude, varga) {
  const signIndex = Math.floor(longitude / 30); // base sign (0-11)
  const posInSign = longitude % 30;
  const divisionSize = 30 / varga;
  const divisionIndex = Math.floor(posInSign / divisionSize);

  let finalSign;
  if ((signIndex % 2) === 0) {
    // Odd signs (Aries=0, Gemini=2,…)
    finalSign = (signIndex + divisionIndex) % 12;
  } else {
    // Even signs (Taurus=1, Cancer=3,…)
    finalSign = (signIndex + (varga - divisionIndex - 1)) % 12;
  }

  return SIGNS[finalSign];
}

// API endpoint
app.post("/get-kundli", (req, res) => {
  const { date, time, lat, lon, tz, vargas } = req.body;

  if (!date || !time || lat === undefined || lon === undefined || tz === undefined) {
    return res.status(400).json({ error: "Missing parameters" });
  }

  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);

  const utHour = hour - tz + minute / 60;
  const jd = swe.swe_julday(year, month, day, utHour, swe.SE_GREG_CAL);

  let kundli = { planets: [], lagna: {} };

  // Planets
  kundli.planets = PLANETS.map(p => {
    let planetPos = swe.swe_calc_ut(jd, p.id, 0);

    if (p.name === "Ketu") {
      planetPos.longitude = (planetPos.longitude + 180) % 360;
    }

    let planetData = {
      name: p.name,
      longitude: planetPos.longitude,
      rashi: getZodiacSign(planetPos.longitude),
      nakshatra: getNakshatra(planetPos.longitude),
      navamsa: getNavamsa(planetPos.longitude),
    };

    // Add requested Vargas
    if (vargas && Array.isArray(vargas)) {
      planetData.vargas = {};
      vargas.forEach(v => {
        planetData.vargas[`D${v}`] = getVargaSign(planetPos.longitude, v);
      });
    }

    return planetData;
  });

  // Lagna
  const ascmc = swe.swe_houses(jd, lat, lon, "P");
  const ascLongitude = ascmc.ascendant;

  kundli.lagna = {
    longitude: ascLongitude,
    rashi: getZodiacSign(ascLongitude),
    nakshatra: getNakshatra(ascLongitude),
    navamsa: getNavamsa(ascLongitude),
  };

  if (vargas && Array.isArray(vargas)) {
    kundli.lagna.vargas = {};
    vargas.forEach(v => {
      kundli.lagna.vargas[`D${v}`] = getVargaSign(ascLongitude, v);
    });
  }

  res.json(kundli);
});

app.listen(3000, () => console.log("Kundli API running on port 3000"));
