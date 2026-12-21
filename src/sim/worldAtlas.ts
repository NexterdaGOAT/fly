import type { ContinentId } from './continents';

export interface AtlasLocation {
  id: string;
  continentId: ContinentId;
  name: string;
  kind: 'city' | 'base';
  sectorIndex: number; // maps onto 0, 1, 2 for live 3D raid
  defense: number; // 1..5
  rewardCredits: number;
  rewardXp: number;
  x: number;
  z: number;
}

const CITY_NAMES: Record<ContinentId, string[]> = {
  north_america: [
    'New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix', 'Philadelphia', 'San Antonio', 'San Diego',
    'Dallas', 'San Jose', 'Austin', 'Jacksonville', 'Fort Worth', 'Columbus', 'Charlotte', 'San Francisco',
    'Indianapolis', 'Seattle', 'Denver', 'Washington D.C.', 'Boston', 'El Paso', 'Nashville', 'Detroit',
    'Portland', 'Memphis', 'Las Vegas', 'Louisville', 'Baltimore', 'Milwaukee', 'Albuquerque', 'Tucson',
    'Fresno', 'Sacramento', 'Kansas City', 'Atlanta', 'Miami', 'Oakland', 'Minneapolis', 'New Orleans',
    'Toronto', 'Montreal', 'Vancouver', 'Calgary', 'Edmonton', 'Ottawa', 'Winnipeg', 'Quebec City',
    'Mexico City', 'Guadalajara', 'Monterrey', 'Puebla', 'Tijuana', 'Cancun', 'Havana', 'Anchorage',
  ],
  south_america: [
    'Sao Paulo', 'Rio de Janeiro', 'Buenos Aires', 'Lima', 'Bogota', 'Santiago', 'Caracas', 'Belo Horizonte',
    'Brasilia', 'Fortaleza', 'Salvador', 'Curitiba', 'Recife', 'Porto Alegre', 'Manaus', 'Belem',
    'Guayaquil', 'Quito', 'Medellin', 'Cali', 'Barranquilla', 'Cartagena', 'Montevideo', 'Asuncion',
    'La Paz', 'Santa Cruz', 'Cochabamba', 'Cordoba', 'Rosario', 'Mendoza', 'Valparaiso', 'Concepcion',
    'Antofagasta', 'Arequipa', 'Trujillo', 'Cusco', 'Maracaibo', 'Valencia', 'Goiania', 'Campinas',
    'Florianopolis', 'Vitoria', 'Natal', 'Maceio', 'Georgetown', 'Paramaribo', 'Cayenne', 'Ushuaia',
    'Bariloche', 'Iquitos', 'Bucaramanga', 'Punta Arenas', 'Tucuman', 'Salta', 'Uberlandia', 'Joao Pessoa',
  ],
  europe: [
    'London', 'Paris', 'Berlin', 'Madrid', 'Rome', 'Vienna', 'Hamburg', 'Munich',
    'Milan', 'Naples', 'Turin', 'Barcelona', 'Seville', 'Lisbon', 'Porto', 'Amsterdam',
    'Rotterdam', 'Brussels', 'Antwerp', 'Zurich', 'Geneva', 'Prague', 'Warsaw', 'Krakow',
    'Budapest', 'Bucharest', 'Sofia', 'Athens', 'Thessaloniki', 'Stockholm', 'Gothenburg', 'Oslo',
    'Bergen', 'Copenhagen', 'Helsinki', 'Dublin', 'Edinburgh', 'Manchester', 'Birmingham', 'Lyon',
    'Marseille', 'Toulouse', 'Nice', 'Frankfurt', 'Cologne', 'Stuttgart', 'Venice', 'Florence',
    'Bologna', 'Belgrade', 'Zagreb', 'Ljubljana', 'Bratislava', 'Tallinn', 'Riga', 'Vilnius',
  ],
  africa: [
    'Cairo', 'Lagos', 'Kinshasa', 'Johannesburg', 'Cape Town', 'Nairobi', 'Casablanca', 'Algiers',
    'Addis Ababa', 'Dar es Salaam', 'Khartoum', 'Alexandria', 'Abidjan', 'Accra', 'Dakar', 'Tunis',
    'Tripoli', 'Luanda', 'Maputo', 'Harare', 'Lusaka', 'Kampala', 'Kigali', 'Pretoria',
    'Durban', 'Gqeberha', 'Rabat', 'Marrakesh', 'Tangier', 'Giza', 'Aswan', 'Luxor',
    'Mombasa', 'Arusha', 'Zanzibar', 'Libreville', 'Yaounde', 'Douala', 'Abuja', 'Kano',
    'Bamako', 'Niamey', 'Ouagadougou', 'Conakry', 'Freetown', 'Monrovia', 'Windhoek', 'Gaborone',
    'Antananarivo', 'Port Louis', 'Brazzaville', 'Asmara', 'Djibouti', 'Mogadishu', 'Benghazi', 'Oran',
  ],
  asia: [
    'Tokyo', 'Osaka', 'Kyoto', 'Yokohama', 'Seoul', 'Busan', 'Beijing', 'Shanghai',
    'Shenzhen', 'Guangzhou', 'Chengdu', 'Chongqing', 'Hong Kong', 'Taipei', 'Singapore', 'Bangkok',
    'Jakarta', 'Manila', 'Kuala Lumpur', 'Ho Chi Minh City', 'Hanoi', 'Delhi', 'Mumbai', 'Bengaluru',
    'Hyderabad', 'Chennai', 'Kolkata', 'Karachi', 'Lahore', 'Dhaka', 'Colombo', 'Kathmandu',
    'Dubai', 'Abu Dhabi', 'Doha', 'Riyadh', 'Jeddah', 'Kuwait City', 'Muscat', 'Amman',
    'Ankara', 'Istanbul', 'Baku', 'Tbilisi', 'Almaty', 'Tashkent', 'Ulaanbaatar', 'Sapporo',
    'Fukuoka', 'Incheon', 'Surabaya', 'Cebu', 'Chiang Mai', 'Phuket', 'Pune', 'Ahmedabad',
  ],
  oceania: [
    'Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide', 'Gold Coast', 'Canberra', 'Newcastle',
    'Hobart', 'Darwin', 'Cairns', 'Townsville', 'Geelong', 'Wollongong', 'Sunshine Coast', 'Toowoomba',
    'Auckland', 'Wellington', 'Christchurch', 'Hamilton', 'Tauranga', 'Dunedin', 'Queenstown', 'Napier',
    'Suva', 'Nadi', 'Port Moresby', 'Lae', 'Noumea', 'Papeete', 'Apia', 'Nuku alofa',
    'Honiara', 'Port Vila', 'Palikir', 'Majuro', 'Tarawa', 'Koror', 'Guam Hagatna', 'Saipan',
    'Alice Springs', 'Broome', 'Kalgoorlie', 'Launceston', 'Bendigo', 'Ballarat', 'Mackay', 'Rockhampton',
    'Bundaberg', 'Coffs Harbour', 'Rotorua', 'Nelson', 'Invercargill', 'Palmerston', 'Whangarei', 'Gisborne',
  ],
  antarctica: [
    'McMurdo Hub', 'Amundsen-Scott', 'Vostok Ridge', 'Palmer Point', 'Rothera Cove', 'Casey Station', 'Davis Shelf', 'Mawson Bay',
    'Halley Ice', 'Concordia Dome', 'Esperanza Base', 'Marambio Plateau', 'Bellingshausen', 'Escudero Outpost', 'Syowa Harbor', 'Sanae IV',
    'Troll Peak', 'Neumayer III', 'Scott Terrace', 'Dumont dUrville', 'Mario Zucchelli', 'Jang Bogo', 'Bharati Point', 'Maitri Crest',
    'Zhongshan Pier', 'Great Wall Cove', 'Kunlun Spire', 'Taishan Dome', 'Qinling Station', 'Vernadsky Point', 'Arctowski Bay', 'O Higgins',
    'Prat Anchorage', 'Carlini Point', 'San Martin', 'Belgrano II', 'Orcadas Haven', 'Signy Outpost', 'Bird Island', 'King Edward Point',
    'Weddell Basin', 'Ross Ice Port', 'Vinson Camp', 'Erebus Watch', 'Beardmore Gate', 'Filchner Shelf', 'Ronne Station', 'Ellsworth Post',
    'Byrd Camp', 'Siple Dome', 'Law Dome', 'Lambert Glacier', 'Mertz Point', 'Shackleton Crest', 'Byers Camp', 'Larsen Outpost',
  ],
};

const BASE_PREFIXES: Record<ContinentId, string[]> = {
  north_america: ['Fort', 'Camp', 'AFB', 'NAS', 'NORAD', 'Outpost', 'Citadel', 'Range'],
  south_america: ['Forte', 'Base', 'Bastion', 'Puesto', 'Radar', 'Sector', 'Garrison', 'Condor'],
  europe: ['RAF', 'NATO Base', 'Bastion', 'Bunker', 'Airstrip', 'Citadel', 'Barracks', 'Depot'],
  africa: ['Fort', 'Garrison', 'Outpost', 'FOB', 'Airbase', 'Oasis Post', 'Ridge Base', 'Depot'],
  asia: ['Base', 'Airfield', 'Fortress', 'Command', 'Garrison', 'Radar Post', 'Citadel', 'Silo'],
  oceania: ['RAAF', 'RNZAF', 'Atoll Base', 'Naval Post', 'Radar Cove', 'Strip', 'Garrison', 'Depot'],
  antarctica: ['Polar FOB', 'Ice Dome', 'Subzero Post', 'Glacier Base', 'Radar Spire', 'Bunker', 'Depot', 'Relay'],
};

const BASE_SUFFIXES = [
  'Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel',
  'India', 'Juliet', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa',
  'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-Ray',
  'Yankee', 'Zulu', 'Valkyrie', 'Sentinel', 'Orion', 'Atlas', 'Vanguard', 'Aegis',
  'Titan', 'Apex', 'Spectre', 'Falcon', 'Ironclad', 'Storm', 'Horizon', 'Obsidian',
  'Phoenix', 'Thunder', 'Arctic', 'Summit', 'Tempest', 'Raptor', 'Bastion', 'Griffin',
  'Paladin', 'Hammer', 'Shadow', 'Trident',
];

function buildContinentLocations(continentId: ContinentId, tierOffset: number): AtlasLocation[] {
  const cities = CITY_NAMES[continentId];
  const prefixes = BASE_PREFIXES[continentId];
  const out: AtlasLocation[] = [];

  // 56 Named Real-World Cities
  cities.forEach((name, idx) => {
    const angle = (idx / cities.length) * Math.PI * 2 + tierOffset * 0.4;
    const rad = 220 + ((idx * 173) % 1900);
    const defense = Math.min(5, 1 + Math.floor((idx % 12) / 3) + Math.floor(tierOffset / 3));
    out.push({
      id: `${continentId}_city_${idx}`,
      continentId,
      name,
      kind: 'city',
      sectorIndex: idx % 3,
      defense,
      rewardCredits: 90 + defense * 35,
      rewardXp: 120 + defense * 40,
      x: Math.round(Math.cos(angle) * rad),
      z: Math.round(Math.sin(angle) * rad),
    });
  });

  // 52 Fortified Military Bases (56 + 52 = 108 locations per continent -> 756 total!)
  for (let i = 0; i < 52; i++) {
    const prefix = prefixes[i % prefixes.length];
    const suffix = BASE_SUFFIXES[i % BASE_SUFFIXES.length];
    const angle = (i / 52) * Math.PI * 2 + 0.35 + tierOffset * 0.25;
    const rad = 320 + ((i * 211) % 2100);
    const defense = Math.min(5, 2 + (i % 4));
    out.push({
      id: `${continentId}_base_${i}`,
      continentId,
      name: `${prefix} ${suffix}`,
      kind: 'base',
      sectorIndex: i % 3,
      defense,
      rewardCredits: 120 + defense * 42,
      rewardXp: 160 + defense * 48,
      x: Math.round(Math.cos(angle) * rad),
      z: Math.round(Math.sin(angle) * rad),
    });
  }

  return out;
}

export const WORLD_ATLAS: Record<ContinentId, AtlasLocation[]> = {
  north_america: buildContinentLocations('north_america', 0),
  south_america: buildContinentLocations('south_america', 1),
  europe: buildContinentLocations('europe', 2),
  africa: buildContinentLocations('africa', 3),
  asia: buildContinentLocations('asia', 4),
  oceania: buildContinentLocations('oceania', 5),
  antarctica: buildContinentLocations('antarctica', 6),
};

export const TOTAL_ATLAS_COUNT = Object.values(WORLD_ATLAS).reduce((acc, list) => acc + list.length, 0);
