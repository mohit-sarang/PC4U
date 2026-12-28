const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');

// Import all schemas
const { CPU, Motherboard, RAM, Storage, GPU, PSU, Cooler, Case } = require('./models/Component');
const reviewRoutes = require('./routes/reviewRoutes');
const buildRoutes = require('./routes/buildRoutes');
const authRoutes = require('./routes/authRoutes');
const orderRoutes = require('./routes/orderRoutes');
const userRoutes = require('./routes/userRoutes');
const prebuiltRoutes = require('./routes/prebuiltRoutes');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const err = new Error('Not allowed by CORS');
      err.status = 403;
      return callback(err);
    },
  })
);
app.use(express.json({ limit: '100kb' }));
app.use('/api/review-pc', reviewRoutes);
app.use('/api/builds', buildRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/users', userRoutes);
app.use('/api/prebuilts', prebuiltRoutes);

const dbURI = process.env.MONGODB_URI;

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(dbURI);
    console.log(`✅ Success! MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`❌ Connection Failed: ${error.message}`);
    process.exit(1);
  }
};

connectDB();

// ------------------------------------
// THE MASSIVE SEED ROUTE (Developer Tool)
// ------------------------------------
app.get('/api/seed', async (req, res) => {
  try {
    // 1. Wipe the old database clean
    await Promise.all([
      CPU.deleteMany({}), Motherboard.deleteMany({}), RAM.deleteMany({}),
      Storage.deleteMany({}), GPU.deleteMany({}), PSU.deleteMany({}),
      Cooler.deleteMany({}), Case.deleteMany({})
    ]);

    // 2. Inject Phase 01: Platform (16 CPUs)
    await CPU.create([
      {
        name: 'RYZEN 9 7950X3D', brand: 'AMD', price: 62000,
        imageURL: 'https://m.media-amazon.com/images/I/616VM20+AzL._AC_SX679_.jpg',
        coreCount: 16, threadCount: 32, socketType: 'AM5', tdp: 120, wattage: 120,
        specs: { socket: 'AM5', cores: '16 Cores (32 Threads)', baseBoostClock: '4.2–5.7 GHz', integratedGraphics: true }
      },
      {
        name: 'RYZEN 9 7950X', brand: 'AMD', price: 52000,
        imageURL: 'https://m.media-amazon.com/images/I/616VM20+AzL._AC_SX679_.jpg',
        coreCount: 16, threadCount: 32, socketType: 'AM5', tdp: 170, wattage: 170,
        specs: { socket: 'AM5', cores: '16 Cores (32 Threads)', baseBoostClock: '4.5–5.7 GHz', integratedGraphics: true }
      },
      {
        name: 'RYZEN 9 7900X', brand: 'AMD', price: 41000,
        imageURL: 'https://m.media-amazon.com/images/I/616VM20+AzL._AC_SX679_.jpg',
        coreCount: 12, threadCount: 24, socketType: 'AM5', tdp: 170, wattage: 170,
        specs: { socket: 'AM5', cores: '12 Cores (24 Threads)', baseBoostClock: '4.7–5.6 GHz', integratedGraphics: true }
      },
      {
        name: 'RYZEN 7 7800X3D', brand: 'AMD', price: 35000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/51hfER1cZVL._SL1500_.jpg',
        coreCount: 8, threadCount: 16, socketType: 'AM5', tdp: 120, wattage: 120,
        specs: { socket: 'AM5', cores: '8 Cores (16 Threads)', baseBoostClock: '4.2–5.0 GHz', integratedGraphics: true }
      },
      {
        name: 'RYZEN 7 7700X', brand: 'AMD', price: 29000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/51hfER1cZVL._SL1500_.jpg',
        coreCount: 8, threadCount: 16, socketType: 'AM5', tdp: 105, wattage: 105,
        specs: { socket: 'AM5', cores: '8 Cores (16 Threads)', baseBoostClock: '4.5–5.4 GHz', integratedGraphics: true }
      },
      {
        name: 'RYZEN 5 7600X', brand: 'AMD', price: 21000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/61h39mKsSBL._SL1500_.jpg',
        coreCount: 6, threadCount: 12, socketType: 'AM5', tdp: 105, wattage: 105,
        specs: { socket: 'AM5', cores: '6 Cores (12 Threads)', baseBoostClock: '4.7–5.3 GHz', integratedGraphics: true }
      },
      {
        name: 'RYZEN 5 7600', brand: 'AMD', price: 18500,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/61h39mKsSBL._SL1500_.jpg',
        coreCount: 6, threadCount: 12, socketType: 'AM5', tdp: 65, wattage: 65,
        specs: { socket: 'AM5', cores: '6 Cores (12 Threads)', baseBoostClock: '3.8–5.1 GHz', integratedGraphics: true }
      },
      {
        name: 'RYZEN 7 5800X3D', brand: 'AMD', price: 27000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/51hfER1cZVL._SL1500_.jpg',
        coreCount: 8, threadCount: 16, socketType: 'AM4', tdp: 105, wattage: 105,
        specs: { socket: 'AM4', cores: '8 Cores (16 Threads)', baseBoostClock: '3.4–4.5 GHz', integratedGraphics: false }
      },
      {
        name: 'CORE I9-14900K', brand: 'Intel', price: 54000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/61My4F2-XUL._SL1500_.jpg',
        coreCount: 24, threadCount: 32, socketType: 'LGA1700', tdp: 253, wattage: 253,
        specs: { socket: 'LGA1700', cores: '24 Cores (8P+16E)', baseBoostClock: '3.2–6.0 GHz', integratedGraphics: true }
      },
      {
        name: 'CORE I7-14700K', brand: 'Intel', price: 38000,
        imageURL: 'https://rukminim2.flixcart.com/image/1494/1494/xif0q/processor/n/i/3/-original-imagngzvfmhyzw3u.jpeg?q=90',
        coreCount: 20, threadCount: 28, socketType: 'LGA1700', tdp: 253, wattage: 253,
        specs: { socket: 'LGA1700', cores: '20 Cores (8P+12E)', baseBoostClock: '3.4–5.6 GHz', integratedGraphics: true }
      },
      {
        name: 'CORE I5-14600K', brand: 'Intel', price: 29000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/41NgKlCJOzL._SY300_SX300_QL70_FMwebp_.jpg',
        coreCount: 14, threadCount: 20, socketType: 'LGA1700', tdp: 181, wattage: 181,
        specs: { socket: 'LGA1700', cores: '14 Cores (6P+8E)', baseBoostClock: '3.5–5.3 GHz', integratedGraphics: true }
      },
      {
        name: 'CORE I9-13900K', brand: 'Intel', price: 49000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/61My4F2-XUL._SL1500_.jpg',
        coreCount: 24, threadCount: 32, socketType: 'LGA1700', tdp: 253, wattage: 253,
        specs: { socket: 'LGA1700', cores: '24 Cores (8P+16E)', baseBoostClock: '3.0–5.8 GHz', integratedGraphics: true }
      },
      {
        name: 'CORE I7-13700K', brand: 'Intel', price: 34000,
        imageURL: 'https://rukminim2.flixcart.com/image/1494/1494/xif0q/processor/n/i/3/-original-imagngzvfmhyzw3u.jpeg?q=90',
        coreCount: 16, threadCount: 24, socketType: 'LGA1700', tdp: 253, wattage: 253,
        specs: { socket: 'LGA1700', cores: '16 Cores (8P+8E)', baseBoostClock: '3.4–5.4 GHz', integratedGraphics: true }
      },
      {
        name: 'CORE I5-13600K', brand: 'Intel', price: 26500,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/41NgKlCJOzL._SY300_SX300_QL70_FMwebp_.jpg',
        coreCount: 14, threadCount: 20, socketType: 'LGA1700', tdp: 181, wattage: 181,
        specs: { socket: 'LGA1700', cores: '14 Cores (6P+8E)', baseBoostClock: '3.5–5.1 GHz', integratedGraphics: true }
      },
      {
        name: 'CORE I5-13400F', brand: 'Intel', price: 18000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/41NgKlCJOzL._SY300_SX300_QL70_FMwebp_.jpg',
        coreCount: 10, threadCount: 16, socketType: 'LGA1700', tdp: 148, wattage: 148,
        specs: { socket: 'LGA1700', cores: '10 Cores (6P+4E)', baseBoostClock: '2.5–4.6 GHz', integratedGraphics: false }
      },
      {
        name: 'CORE I3-13100F', brand: 'Intel', price: 10500,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/51rW5sHx+2L._SX679_.jpg',
        coreCount: 4, threadCount: 8, socketType: 'LGA1700', tdp: 89, wattage: 89,
        specs: { socket: 'LGA1700', cores: '4 Cores (4P+0E)', baseBoostClock: '3.4–4.5 GHz', integratedGraphics: false }
      }
    ]);

    await Motherboard.create([
      {
        name: 'ROG CROSSHAIR X670E HERO', brand: 'ASUS', price: 65000,
        imageURL: 'https://storage-asset.msi.com/global/picture/image/feature/mb/PRO-B760/pro-b760-p-wifi-ddr4/msi-pro-b790-p-wifi-ddr4-hero-block03.png',
        socketType: 'AM5', formFactor: 'ATX', memoryType: 'DDR5', wattage: 60,
        specs: { socket: 'AM5', chipset: 'X670E', memoryType: 'DDR5', formFactor: 'ATX', m2Slots: 5 }
      },
      {
        name: 'X670 AORUS ELITE AX', brand: 'GIGABYTE', price: 29000,
        imageURL: 'https://static.gigabyte.com/StaticFile/Image/Global/f224ac30e30bec632a392ddd3f78a707/Product/34940',
        socketType: 'AM5', formFactor: 'ATX', memoryType: 'DDR5', wattage: 55,
        specs: { socket: 'AM5', chipset: 'X670', memoryType: 'DDR5', formFactor: 'ATX', m2Slots: 4 }
      },
      {
        name: 'ROG STRIX B650-A GAMING WIFI', brand: 'ASUS', price: 22500,
        imageURL: 'https://m.media-amazon.com/images/I/81qAIrrfrgL.jpg',
        socketType: 'AM5', formFactor: 'ATX', memoryType: 'DDR5', wattage: 50,
        specs: { socket: 'AM5', chipset: 'B650', memoryType: 'DDR5', formFactor: 'ATX', m2Slots: 3 }
      },
      {
        name: 'B650 TOMAHAWK WIFI', brand: 'MSI', price: 19000,
        imageURL: 'https://m.media-amazon.com/images/I/71X3-JpWlAL.jpg',
        socketType: 'AM5', formFactor: 'ATX', memoryType: 'DDR5', wattage: 50,
        specs: { socket: 'AM5', chipset: 'B650', memoryType: 'DDR5', formFactor: 'ATX', m2Slots: 3 }
      },
      {
        name: 'PRO B650M-A WIFI', brand: 'MSI', price: 15000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRlBX9uZywW2OmYAcGPaKCu9uZGErEECvolQgpQATcDcw&s',
        socketType: 'AM5', formFactor: 'Micro-ATX', memoryType: 'DDR5', wattage: 45,
        specs: { socket: 'AM5', chipset: 'B650', memoryType: 'DDR5', formFactor: 'mATX', m2Slots: 2 }
      },
      {
        name: 'B550 AORUS ELITE AX V2', brand: 'GIGABYTE', price: 14000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQVIm9gsikJ4MipGlYgw7Qc7AVVqB6g3kUw4XkbMFgzXw&s=10',
        socketType: 'AM4', formFactor: 'ATX', memoryType: 'DDR4', wattage: 45,
        specs: { socket: 'AM4', chipset: 'B550', memoryType: 'DDR4', formFactor: 'ATX', m2Slots: 2 }
      },
      {
        name: 'ROG MAXIMUS Z790 DARK HERO', brand: 'ASUS', price: 68000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/81rX0VhoStL._SX679_.jpg',
        socketType: 'LGA1700', formFactor: 'ATX', memoryType: 'DDR5', wattage: 60,
        specs: { socket: 'LGA1700', chipset: 'Z790', memoryType: 'DDR5', formFactor: 'ATX', m2Slots: 5 }
      },
      {
        name: 'Z790 AORUS PRO X', brand: 'GIGABYTE', price: 38000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/81WPA9f1QPL._SX679_.jpg',
        socketType: 'LGA1700', formFactor: 'ATX', memoryType: 'DDR5', wattage: 55,
        specs: { socket: 'LGA1700', chipset: 'Z790', memoryType: 'DDR5', formFactor: 'ATX', m2Slots: 5 }
      },
      {
        name: 'MAG Z790 TOMAHAWK WIFI', brand: 'MSI', price: 27000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/71Aeeb-E7nL._SY450_.jpg',
        socketType: 'LGA1700', formFactor: 'ATX', memoryType: 'DDR5', wattage: 55,
        specs: { socket: 'LGA1700', chipset: 'Z790', memoryType: 'DDR5', formFactor: 'ATX', m2Slots: 4 }
      },
      {
        name: 'TUF GAMING Z790-PLUS WIFI', brand: 'ASUS', price: 24000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/61wk8tJ+PBL._SY450_.jpg',
        socketType: 'LGA1700', formFactor: 'ATX', memoryType: 'DDR5', wattage: 50,
        specs: { socket: 'LGA1700', chipset: 'Z790', memoryType: 'DDR5', formFactor: 'ATX', m2Slots: 4 }
      },
      {
        name: 'B760M AORUS ELITE AX', brand: 'GIGABYTE', price: 16500,
        imageURL: 'https://dlcdnwebimgs.asus.com/gain/F17834FA-586C-40FA-A2AD-24D07A3431A0/w717/h525/fwebp',
        socketType: 'LGA1700', formFactor: 'Micro-ATX', memoryType: 'DDR5', wattage: 45,
        specs: { socket: 'LGA1700', chipset: 'B760', memoryType: 'DDR5', formFactor: 'mATX', m2Slots: 2 }
      },
      {
        name: 'PRO B760-P WIFI DDR4', brand: 'MSI', price: 13500,
        imageURL: 'https://dlcdnwebimgs.asus.com/gain/8E88DC59-A399-4385-8BCB-C3877F4EB746/w717/h525/fwebp',
        socketType: 'LGA1700', formFactor: 'ATX', memoryType: 'DDR4', wattage: 45,
        specs: { socket: 'LGA1700', chipset: 'B760', memoryType: 'DDR4', formFactor: 'ATX', m2Slots: 2 }
      }
    ]);

    // 3. Inject Phase 02: Memory & Storage
    await RAM.create([
      {
        name: 'DOMINATOR TITANIUM 64GB (2x32GB)', brand: 'Corsair', price: 28000,
        imageURL: 'https://encrypted-tbn3.gstatic.com/shopping?q=tbn:ANd9GcSQdOoT2iktsCXoPQfzaSPQBo9aexfb12Zf1X73TiOF0pD42igaoFa85er_mznhWCiOjKYJVyY9veG4XZv-kQyu-nrEzqZ3EQ',
        capacity: '64GB', speed: 'DDR5-6600', wattage: 15,
        specs: { memoryType: 'DDR5', capacity: '64GB (2x32GB)', speed: '6600MHz' }
      },
      {
        name: 'TRIDENT Z5 NEO RGB 64GB (2x32GB)', brand: 'G.Skill', price: 24500,
        imageURL: 'https://encrypted-tbn1.gstatic.com/shopping?q=tbn:ANd9GcSaaxvZdkoSY-Rx4cRDQLwzIrTf_5Jnmb_Kp0VxStJSza_EL6zOTULcvtYddWrOctoh56h5hkSGn7eWuUFV-YxMHc6SOJFK',
        capacity: '64GB', speed: 'DDR5-6000', wattage: 15,
        specs: { memoryType: 'DDR5', capacity: '64GB (2x32GB)', speed: '6000MHz' }
      },
      {
        name: 'VENGEANCE RGB 32GB (2x16GB)', brand: 'Corsair', price: 12500,
        imageURL: 'https://encrypted-tbn2.gstatic.com/shopping?q=tbn:ANd9GcS9Ccg_bazheWWSmyQ2FE6V_w1ov1AsdcFOoACgmfcMFY1pv6pzInRIpA85RsFwqiPaJ0nfQrHGIObyPxmZQbZESPhcpD_L4R4jciz7Pf2gN31609iIezNXu6g',
        capacity: '32GB', speed: 'DDR5-6400', wattage: 12,
        specs: { memoryType: 'DDR5', capacity: '32GB (2x16GB)', speed: '6400MHz' }
      },
      {
        name: 'FLARE X5 32GB (2x16GB)', brand: 'G.Skill', price: 10500,
        imageURL: 'https://m.media-amazon.com/images/I/61gD0yqG+AL.jpg',
        capacity: '32GB', speed: 'DDR5-6000', wattage: 12,
        specs: { memoryType: 'DDR5', capacity: '32GB (2x16GB)', speed: '6000MHz' }
      },
      {
        name: 'FURY BEAST 32GB (2x16GB)', brand: 'Kingston', price: 11000,
        imageURL: 'https://encrypted-tbn2.gstatic.com/shopping?q=tbn:ANd9GcRHqDTDm9HeoTGSiUhcNSzmxWUZzpU7qz6GCxT3YdCBL6SN1n4YJzWVM96xpvx0fHY3aAjcTSWm3lfClXSns9vdB346zdrR58k0oGnRXfQ2wRqjZj80JCPQ',
        capacity: '32GB', speed: 'DDR5-5600', wattage: 12,
        specs: { memoryType: 'DDR5', capacity: '32GB (2x16GB)', speed: '5600MHz' }
      },
      {
        name: 'VENGEANCE LPX 32GB (2x16GB)', brand: 'Corsair', price: 7500,
        imageURL: 'https://encrypted-tbn2.gstatic.com/shopping?q=tbn:ANd9GcTl6-8RlyTSFZxH8thWLHXIiAnWHnoSdGR1wY7H7ZIOkOWMZ5GqFvmUasxCdi8Abej2jB6nW3BiOuWqr7JgnCLpOjicwelU3iORjWS8h1U-OB-aEZFziUjLwkg',
        capacity: '32GB', speed: 'DDR4-3600', wattage: 10,
        specs: { memoryType: 'DDR4', capacity: '32GB (2x16GB)', speed: '3600MHz' }
      },
      {
        name: 'RIPJAWS V 16GB (2x8GB)', brand: 'G.Skill', price: 4500,
        imageURL: 'https://m.media-amazon.com/images/I/618SEnJR1nL.jpg',
        capacity: '16GB', speed: 'DDR4-3200', wattage: 10,
        specs: { memoryType: 'DDR4', capacity: '16GB (2x8GB)', speed: '3200MHz' }
      }
    ]);

    await Storage.create([
      {
        name: 'T700 2TB GEN5', brand: 'Crucial', price: 28000,
        imageURL: 'https://images-eu.ssl-images-amazon.com/images/I/41UOk+pwd3L._AC_UL495_SR435,495_.jpg',
        capacity: '2TB', type: 'NVMe M.2 Gen5', wattage: 10,
        specs: { interface: 'M.2 NVMe', pcieGen: 'PCIe 5.0', capacity: '2TB' }
      },
      {
        name: '990 PRO 4TB', brand: 'Samsung', price: 32000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT7ceyafzOMTZi0I-hJ_oNLkmYNLeuDKREPRdvDhzBazufxoUTQPSPlrZ4&s=10',
        capacity: '4TB', type: 'NVMe M.2 Gen4', wattage: 8,
        specs: { interface: 'M.2 NVMe', pcieGen: 'PCIe 4.0', capacity: '4TB' }
      },
      {
        name: '990 PRO 2TB', brand: 'Samsung', price: 16500,
        imageURL: 'https://m.media-amazon.com/images/I/61D9foQdhDL.jpg',
        capacity: '2TB', type: 'NVMe M.2 Gen4', wattage: 8,
        specs: { interface: 'M.2 NVMe', pcieGen: 'PCIe 4.0', capacity: '2TB' }
      },
      {
        name: 'SN850X 2TB', brand: 'WD Black', price: 15500,
        imageURL: 'https://m.media-amazon.com/images/I/61pqcxBopmL.jpg',
        capacity: '2TB', type: 'NVMe M.2 Gen4', wattage: 8,
        specs: { interface: 'M.2 NVMe', pcieGen: 'PCIe 4.0', capacity: '2TB' }
      },
      {
        name: 'KC3000 1TB', brand: 'Kingston', price: 8000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/61b1pY91OlL._SX450_.jpg',
        capacity: '1TB', type: 'NVMe M.2 Gen4', wattage: 7,
        specs: { interface: 'M.2 NVMe', pcieGen: 'PCIe 4.0', capacity: '1TB' }
      },
      {
        name: '970 EVO PLUS 1TB', brand: 'Samsung', price: 6500,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/81BIRmPUAgL._SX679_.jpg',
        capacity: '1TB', type: 'NVMe M.2 Gen3', wattage: 6,
        specs: { interface: 'M.2 NVMe', pcieGen: 'PCIe 3.0', capacity: '1TB' }
      },
      {
        name: 'MX500 2TB', brand: 'Crucial', price: 11000,
        imageURL: 'https://m.media-amazon.com/images/I/51BZEAbbFDL._AC_UF1000,1000_QL80_.jpg',
        capacity: '2TB', type: 'SATA SSD', wattage: 5,
        specs: { interface: 'SATA', pcieGen: 'SATA III', capacity: '2TB' }
      },
      {
        name: 'BARRACUDA 4TB', brand: 'Seagate', price: 8500,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/41kLkk2AcIL._SY300_SX300_QL70_FMwebp_.jpg',
        capacity: '4TB', type: 'HDD 7200RPM', wattage: 8,
        specs: { interface: 'SATA', pcieGen: 'SATA III', capacity: '4TB' }
      }
    ]);

    // 4. Inject Phase 03: GPU & Power (16 GPUs)
    await GPU.create([
      {
        name: 'GEFORCE RTX 4090 FOUNDERS', brand: 'NVIDIA', price: 165000,
        imageURL: 'https://m.media-amazon.com/images/I/514QPBuqGyL._AC_SX569_.jpg',
        vram: '24GB', length: 304, tdp: 450, wattage: 450,
        specs: { vram: '24GB GDDR6X', recommendedPsuW: 850 }
      },
      {
        name: 'ROG STRIX RTX 4090 OC', brand: 'ASUS', price: 185000,
        imageURL: 'https://m.media-amazon.com/images/I/71Bi6UsIoIL.jpg',
        vram: '24GB', length: 357, tdp: 450, wattage: 450,
        specs: { vram: '24GB GDDR6X', recommendedPsuW: 1000 }
      },
      {
        name: 'GEFORCE RTX 4080 SUPER', brand: 'NVIDIA', price: 95000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS7sFOtf287Lbqc9P4usgDlUfhpKK7OI5x34IbtzaJd7F9GisV9UmL6DMwa&s=10',
        vram: '16GB', length: 310, tdp: 320, wattage: 320,
        specs: { vram: '16GB GDDR6X', recommendedPsuW: 750 }
      },
      {
        name: 'TUF GAMING RTX 4080 SUPER', brand: 'ASUS', price: 102000,
        imageURL: 'https://m.media-amazon.com/images/I/81rCZZvkIVL.jpg',
        vram: '16GB', length: 348, tdp: 320, wattage: 320,
        specs: { vram: '16GB GDDR6X', recommendedPsuW: 850 }
      },
      {
        name: 'GEFORCE RTX 4070 TI SUPER', brand: 'GIGABYTE', price: 78000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTv8ECK0iilGxKRXBBxKYU6oIjJ-_1fJYI_MqLc2-2XMg&s=10',
        vram: '16GB', length: 300, tdp: 285, wattage: 285,
        specs: { vram: '16GB GDDR6X', recommendedPsuW: 750 }
      },
      {
        name: 'GEFORCE RTX 4070 SUPER', brand: 'MSI', price: 62000,
        imageURL: 'https://m.media-amazon.com/images/I/512T3hTT5ZL.jpg',
        vram: '12GB', length: 267, tdp: 220, wattage: 220,
        specs: { vram: '12GB GDDR6X', recommendedPsuW: 650 }
      },
      {
        name: 'GEFORCE RTX 4060 TI', brand: 'ZOTAC', price: 38000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/51mC+P7V6XL._SY300_SX300_QL70_FMwebp_.jpg',
        vram: '8GB', length: 225, tdp: 160, wattage: 160,
        specs: { vram: '8GB GDDR6', recommendedPsuW: 550 }
      },
      {
        name: 'GEFORCE RTX 4060', brand: 'GIGABYTE', price: 29000,
        imageURL: 'https://m.media-amazon.com/images/I/81sIB+hIqhL.jpg',
        vram: '8GB', length: 200, tdp: 115, wattage: 150,
        specs: { vram: '8GB GDDR6', recommendedPsuW: 550 }
      },
      {
        name: 'RADEON RX 7900 XTX NITRO+', brand: 'Sapphire', price: 105000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRtLUnCbmWfGAW4fMKhg1dQF0xYuSkyC54gS8Ae0kMgvxjf32oUzGp4CHjV&s=10',
        vram: '24GB', length: 320, tdp: 420, wattage: 420,
        specs: { vram: '24GB GDDR6', recommendedPsuW: 850 }
      },
      {
        name: 'RADEON RX 7900 XTX', brand: 'XFX', price: 98000,
        imageURL: 'https://m.media-amazon.com/images/I/81il2WdPPJL.jpg',
        vram: '24GB', length: 287, tdp: 355, wattage: 355,
        specs: { vram: '24GB GDDR6', recommendedPsuW: 850 }
      },
      {
        name: 'RADEON RX 7900 XT', brand: 'PowerColor', price: 75000,
        imageURL: 'https://m.media-amazon.com/images/I/81AnvEdFSAL.jpg',
        vram: '20GB', length: 276, tdp: 315, wattage: 315,
        specs: { vram: '20GB GDDR6', recommendedPsuW: 750 }
      },
      {
        name: 'RADEON RX 7900 GRE', brand: 'ASRock', price: 54000,
        imageURL: 'https://m.media-amazon.com/images/I/61GRmsGfjcL.jpg',
        vram: '16GB', length: 269, tdp: 260, wattage: 260,
        specs: { vram: '16GB GDDR6', recommendedPsuW: 700 }
      },
      {
        name: 'RADEON RX 7800 XT', brand: 'Sapphire', price: 49000,
        imageURL: 'https://m.media-amazon.com/images/I/71WxRgfmlrL.jpg',
        vram: '16GB', length: 280, tdp: 263, wattage: 263,
        specs: { vram: '16GB GDDR6', recommendedPsuW: 700 }
      },
      {
        name: 'RADEON RX 7700 XT', brand: 'GIGABYTE', price: 42000,
        imageURL: 'https://m.media-amazon.com/images/I/61tneI9kg4L.jpg',
        vram: '12GB', length: 260, tdp: 245, wattage: 245,
        specs: { vram: '12GB GDDR6', recommendedPsuW: 700 }
      },
      {
        name: 'RADEON RX 7600', brand: 'MSI', price: 26000,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/41N8uBHb0bL._SY300_SX300_QL70_FMwebp_.jpg',
        vram: '8GB', length: 210, tdp: 165, wattage: 165,
        specs: { vram: '8GB GDDR6', recommendedPsuW: 550 }
      },
      {
        name: 'ARC A770', brand: 'Intel', price: 28000,
        imageURL: 'https://m.media-amazon.com/images/I/71i24iuoCxL._UF1000,1000_QL80_.jpg',
        vram: '16GB', length: 268, tdp: 225, wattage: 225,
        specs: { vram: '16GB GDDR6', recommendedPsuW: 650 }
      }
    ]);

    await PSU.create([
      {
        name: 'DARK POWER PRO 13 1600W', brand: 'be quiet!', price: 38000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcREOC8KcpvZqGW_6mtzQwDfEcEbOHEyGGykbJ3XPW6jVw&s=10',
        wattage: 0, efficiencyRating: '80+ Titanium', formFactor: 'ATX 3.0',
        specs: { psuWattage: 1600, efficiency: '80+ Titanium', modular: 'Full', formFactor: 'ATX' }
      },
      {
        name: 'HX1500i 1500W', brand: 'Corsair', price: 32000,
        imageURL: 'https://m.media-amazon.com/images/I/71M8sh7La+L._AC_UF1000,1000_QL80_.jpg',
        wattage: 0, efficiencyRating: '80+ Platinum', formFactor: 'ATX 3.0',
        specs: { psuWattage: 1500, efficiency: '80+ Platinum', modular: 'Full', formFactor: 'ATX' }
      },
      {
        name: 'VERTEX GX-1200 1200W', brand: 'Seasonic', price: 21000,
        imageURL: 'https://m.media-amazon.com/images/I/51RxiwmprCL.jpg',
        wattage: 0, efficiencyRating: '80+ Gold', formFactor: 'ATX 3.0',
        specs: { psuWattage: 1200, efficiency: '80+ Gold', modular: 'Full', formFactor: 'ATX' }
      },
      {
        name: 'RM1000x SHIFT 1000W', brand: 'Corsair', price: 18500,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTrm2YkbVJ1OjDZv9xb8U4drOVxgcwHpr2vE-ICq9BSPA&s=10',
        wattage: 0, efficiencyRating: '80+ Gold', formFactor: 'ATX 3.0',
        specs: { psuWattage: 1000, efficiency: '80+ Gold', modular: 'Full', formFactor: 'ATX' }
      },
      {
        name: 'RM850x SHIFT 850W', brand: 'Corsair', price: 12500,
        imageURL: 'https://m.media-amazon.com/images/I/817XSYv70EL.jpg',
        wattage: 0, efficiencyRating: '80+ Gold', formFactor: 'ATX 3.0',
        specs: { psuWattage: 850, efficiency: '80+ Gold', modular: 'Full', formFactor: 'ATX' }
      },
      {
        name: 'FOCUS GX-850', brand: 'Seasonic', price: 11500,
        imageURL: 'https://m.media-amazon.com/images/I/71i6bBc1H8L.jpg',
        wattage: 0, efficiencyRating: '80+ Gold', formFactor: 'ATX',
        specs: { psuWattage: 850, efficiency: '80+ Gold', modular: 'Full', formFactor: 'ATX' }
      },
      {
        name: 'RM750e 750W', brand: 'Corsair', price: 9500,
        imageURL: 'https://m.media-amazon.com/images/I/81yMCss3P5L._AC_UF350,350_QL80_.jpg',
        wattage: 0, efficiencyRating: '80+ Gold', formFactor: 'ATX 3.0',
        specs: { psuWattage: 750, efficiency: '80+ Gold', modular: 'Full', formFactor: 'ATX' }
      },
      {
        name: 'CX650M 650W', brand: 'Corsair', price: 6500,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/414TgqB9rDL._SY300_SX300_QL70_FMwebp_.jpg',
        wattage: 0, efficiencyRating: '80+ Bronze', formFactor: 'ATX',
        specs: { psuWattage: 650, efficiency: '80+ Bronze', modular: 'Semi', formFactor: 'ATX' }
      }
    ]);

    // 5. Inject Phase 04: Infrastructure
    await Cooler.create([
      {
        name: 'RYUJIN III 360 ARGB', brand: 'ASUS', price: 32000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRJ4BhDvVABzXvTMv7--ocSZn1JceIgQO_XkcB1cPROjN2IkmCVWaR6MDQ&s=10',
        type: 'AIO Liquid', radiatorSize: 360, wattage: 15,
        specs: { type: 'AIO Liquid', supportedSockets: ['LGA1700', 'AM4', 'AM5'] }
      },
      {
        name: 'KRAKEN ELITE 360 RGB', brand: 'NZXT', price: 28000,
        imageURL: 'https://m.media-amazon.com/images/I/41BrygKWyuL._AC_UF1000,1000_QL80_.jpg',
        type: 'AIO Liquid', radiatorSize: 360, wattage: 15,
        specs: { type: 'AIO Liquid', supportedSockets: ['LGA1700', 'AM4', 'AM5'] }
      },
      {
        name: 'LIQMAXFLO 360', brand: 'Enermax', price: 14000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT9tiet917C_86IPEYOh2f9xHgzW-uMujnRI62LtdMs7OwB-rAC7E-8Itu_&s=10',
        type: 'AIO Liquid', radiatorSize: 360, wattage: 12,
        specs: { type: 'AIO Liquid', supportedSockets: ['LGA1700', 'AM4', 'AM5'] }
      },
      {
        name: 'KRAKEN 240', brand: 'NZXT', price: 13500,
        imageURL: 'https://m.media-amazon.com/images/W/BW_MEDIAX_AVIF_MEASUREMENT_1306696-T3/images/I/31AbxevdkmL._SX342_SY445_QL70_FMwebp_.jpg',
        type: 'AIO Liquid', radiatorSize: 240, wattage: 10,
        specs: { type: 'AIO Liquid', supportedSockets: ['LGA1700', 'AM4', 'AM5'] }
      },
      {
        name: 'NH-D15 CHROMAX.BLACK', brand: 'Noctua', price: 10500,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSpn76BR0XKk8SwRQ4SAZ8lryyNJiDh-NjT1BO0o91MEA&s=10',
        type: 'Air Cooler', radiatorSize: null, wattage: 5,
        specs: { type: 'Air', supportedSockets: ['LGA1700', 'AM4', 'AM5'] }
      },
      {
        name: 'DARK ROCK PRO 5', brand: 'be quiet!', price: 9500,
        imageURL: 'https://m.media-amazon.com/images/I/71kNp+hhyEL._AC_UF1000,1000_QL80_.jpg',
        type: 'Air Cooler', radiatorSize: null, wattage: 5,
        specs: { type: 'Air', supportedSockets: ['LGA1700', 'AM4', 'AM5'] }
      },
      {
        name: 'AK620 ZERO DARK', brand: 'DeepCool', price: 6500,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSUCkyzgRzUmJ9xW3FeHf880VM_ZhYQtHEVsVf40a6A2w&s',
        type: 'Air Cooler', radiatorSize: null, wattage: 5,
        specs: { type: 'Air', supportedSockets: ['LGA1700', 'AM4', 'AM5'] }
      },
      {
        name: 'PEERLESS ASSASSIN 120 SE', brand: 'Thermalright', price: 3500,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTVJarzcYjurb_l8piymzMATiL4dd42x-_-5hMXsMexMw&s=10',
        type: 'Air Cooler', radiatorSize: null, wattage: 5,
        specs: { type: 'Air', supportedSockets: ['LGA1700', 'AM4', 'AM5'] }
      }
    ]);

    await Case.create([
      {
        name: 'ODYSSEY X', brand: 'Lian Li', price: 45000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT8dmOdBeS5PvE1aH-50M1GhdXWEFEnU8n3zDGO0bRSBw&s=10',
        formFactor: 'Full Tower', motherboardSupport: ['EEB', 'E-ATX', 'ATX'], wattage: 10,
        specs: { supportedFormFactors: ['E-ATX', 'ATX', 'mATX', 'ITX'], caseType: 'Full Tower' }
      },
      {
        name: 'ROG HYPERION GR701', brand: 'ASUS', price: 38000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQAWpKZ_KTkT5w-hXmzDEgNEQyeVLDXlYRklc6gjSCJ9Q&s=10',
        formFactor: 'Full Tower', motherboardSupport: ['E-ATX', 'ATX', 'Micro-ATX'], wattage: 10,
        specs: { supportedFormFactors: ['E-ATX', 'ATX', 'mATX', 'ITX'], caseType: 'Full Tower' }
      },
      {
        name: 'NV7', brand: 'Phanteks', price: 21000,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTqX11P1hJ9wcgfuc2f5TPBI7sNeXRQgM09G6-4lXP3dw&s=10',
        formFactor: 'Full Tower', motherboardSupport: ['E-ATX', 'ATX', 'Micro-ATX'], wattage: 8,
        specs: { supportedFormFactors: ['E-ATX', 'ATX', 'mATX', 'ITX'], caseType: 'Full Tower' }
      },
      {
        name: 'O11 DYNAMIC EVO XL', brand: 'Lian Li', price: 22000,
        imageURL: 'https://m.media-amazon.com/images/I/616CBydzeKL._AC_UF1000,1000_QL80_.jpg',
        formFactor: 'Full Tower', motherboardSupport: ['E-ATX', 'ATX', 'Micro-ATX'], wattage: 8,
        specs: { supportedFormFactors: ['E-ATX', 'ATX', 'mATX', 'ITX'], caseType: 'Full Tower' }
      },
      {
        name: 'O11 VISION', brand: 'Lian Li', price: 14500,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS533ImhRfbVntvgbRhvcGbrJi6nTUcEgLlbT5_iGaF9F5NRWppGNTtAus&s=10',
        formFactor: 'Mid Tower', motherboardSupport: ['E-ATX', 'ATX', 'Micro-ATX'], wattage: 5,
        specs: { supportedFormFactors: ['E-ATX', 'ATX', 'mATX', 'ITX'], caseType: 'Mid Tower' }
      },
      {
        name: 'H9 FLOW', brand: 'NZXT', price: 15500,
        imageURL: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRoI3GahuHvfb8EZvg8EeV67Z9ff6LVxFUPt_CwGM_FrwK_Jz8B_SiH0aY&s=10',
        formFactor: 'Mid Tower', motherboardSupport: ['ATX', 'Micro-ATX', 'Mini-ITX'], wattage: 10,
        specs: { supportedFormFactors: ['ATX', 'mATX', 'ITX'], caseType: 'Mid Tower' }
      },
      {
        name: 'NORTH CHARCOAL BLACK', brand: 'Fractal Design', price: 13500,
        imageURL: 'https://m.media-amazon.com/images/I/71IyDaBF8RL.jpg',
        formFactor: 'Mid Tower', motherboardSupport: ['ATX', 'Micro-ATX', 'Mini-ITX'], wattage: 5,
        specs: { supportedFormFactors: ['ATX', 'mATX', 'ITX'], caseType: 'Mid Tower' }
      },
      {
        name: '4000D AIRFLOW', brand: 'Corsair', price: 8500,
        imageURL: 'https://m.media-amazon.com/images/I/61-u3G8Bg9L._AC_UF1000,1000_QL80_.jpg',
        formFactor: 'Mid Tower', motherboardSupport: ['E-ATX', 'ATX', 'Micro-ATX'], wattage: 5,
        specs: { supportedFormFactors: ['E-ATX', 'ATX', 'mATX', 'ITX'], caseType: 'Mid Tower' }
      },
      {
        name: 'TERRA', brand: 'Fractal Design', price: 16500,
        imageURL: 'https://m.media-amazon.com/images/I/612OAEZ3unL._AC_UF1000,1000_QL80_.jpg',
        formFactor: 'Small Form Factor', motherboardSupport: ['Mini-ITX'], wattage: 0,
        specs: { supportedFormFactors: ['ITX'], caseType: 'Small Form Factor' }
      }
    ]);

    res.status(201).json({ message: 'ARMORY FULLY STOCKED. ALL DATABANKS ONLINE.' });
    
  } catch (error) {
    console.error('Seeding Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ------------------------------------
// THE PRODUCTION DATA ROUTES (React fetches here)
// ------------------------------------
const modelMap = {
  cpu: CPU, mobo: Motherboard, ram: RAM, storage: Storage,
  gpu: GPU, psu: PSU, cooler: Cooler, case: Case
};

app.get('/api/hardware/item/:id', async (req, res) => {
  try {
    const { id } = req.params;
    for (const [category, Model] of Object.entries(modelMap)) {
      const doc = await Model.findById(id).catch(() => null);
      if (doc) {
        return res.json({ ...doc.toObject(), category });
      }
    }
    return res.status(404).json({ error: 'Hardware component not found.' });
  } catch (error) {
    console.error('Database query error:', error);
    res.status(500).json({ error: 'Failed to fetch hardware item from databanks.' });
  }
});

app.get('/api/hardware/:category/:id', async (req, res) => {
  try {
    const { category, id } = req.params;
    const TargetModel = modelMap[category];

    if (!TargetModel) {
      return res.status(404).json({ error: 'Hardware category not found in databanks.' });
    }

    const doc = await TargetModel.findById(id).catch(() => null);
    if (!doc) {
      return res.status(404).json({ error: 'Hardware component not found.' });
    }

    res.json({ ...doc.toObject(), category });
  } catch (error) {
    console.error('Database query error:', error);
    res.status(500).json({ error: 'Failed to fetch hardware item from databanks.' });
  }
});

app.get('/api/hardware/:category', async (req, res) => {
  try {
    const { category } = req.params;
    const TargetModel = modelMap[category];

    if (!TargetModel) {
      return res.status(404).json({ error: 'Hardware category not found in databanks.' });
    }

    const components = await TargetModel.find();
    res.json(components);

  } catch (error) {
    console.error('Database query error:', error);
    res.status(500).json({ error: 'Failed to fetch hardware from databanks.' });
  }
});

// Global 4-arg error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON payload.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request payload too large.' });
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid identifier.' });
  }
  console.error('Unhandled Server Error:', err);
  const status = err?.status || 500;
  const message =
    process.env.NODE_ENV === 'production'
      ? 'Something went wrong.'
      : err?.message || 'Something went wrong.';
  return res.status(status).json({ message });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});