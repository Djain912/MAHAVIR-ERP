/**
 * seed-retailers.js
 * ─────────────────────────────────────────────────────
 * SAFE: No deletes. Only:
 *   1. Updates existing retailers — managerName + isPremium
 *   2. Inserts new retailers from the list not in DB
 *   3. Fixes isPremium: undefined → explicit true/false
 *
 * "Confirm" in Credit Code column → isPremium = true
 * Route derived from MLMN (manager/driver) name.
 *
 * Run: node seed-retailers.js
 * ─────────────────────────────────────────────────────
 */

import mongoose from 'mongoose';

const MONGO_URI = 'mongodb+srv://zootechxai_db_user:RnGF8oggYXsbv89o@cluster0.sb0amk4.mongodb.net/cocacola_erp';

const retailerSchema = new mongoose.Schema({
  name:         { type: String, required: true, trim: true },
  managerName:  { type: String, trim: true },
  phone:        { type: String, default: '' },
  address:      { type: String, default: '' },
  route:        { type: String, required: true, trim: true },
  isPremium:    { type: Boolean, default: false },
  active:       { type: Boolean, default: true },
  totalCreditBalance: { type: Number, default: 0 },
  isCounterCustomer: { type: Boolean, default: false },
}, { strict: false, timestamps: true });

const Retailer = mongoose.model('Retailer', retailerSchema);

// ── Route mapping from MLMN (manager) name ────────────
const ROUTE_MAP = {
  'Ajay':      'Marine Drive Route',
  'Pradeep':   'Mumbai Central Route',
  'Salman':    'Walkeshwar Route',
  'Vaishali':  'Altamount Road Route',
  'Divakar':   'Fort Route',
  'Satish':    'Kalbadevi Route',
  'Uday':      'Dhobi Talaw Route',
  'Vikas':     'Worli Koliwada Route',
  'Vivek':     'Worli Koliwada Route',
  'Jeeshan':   'Madanpura Route',
  'Vikky':     'Walkeshwar Route',
  'W/S':       'Wholesale Route',
  'Prajapati': 'Mahalaxmi Route',
  'Mayur':     'Worli Koliwada Route',
};

// ── Full retailer list — exact data from spreadsheet ──
// isPremium: true  → "Confirm" in Credit Outlets column
const retailers = [
  { name: '3 Big Dots Hospitality',               mgr: 'Ajay',      premium: true  },
  { name: '3 Ka Manghani',                        mgr: 'Pradeep',   premium: false },
  { name: 'Aahar Rest',                           mgr: 'Uday',      premium: false },
  { name: 'Aapki',                                mgr: 'Ajay',      premium: false },
  { name: 'Aarey',                                mgr: 'Ajay',      premium: false },
  { name: 'Aarey 1/2',                            mgr: 'Vaishali',  premium: false },
  { name: 'Aarey 107',                            mgr: 'Ajay',      premium: false },
  { name: 'Aarey 187',                            mgr: 'Vaishali',  premium: false },
  { name: 'Aarey 25',                             mgr: 'Salman',    premium: false },
  { name: 'Aarey 27',                             mgr: 'Ajay',      premium: false },
  { name: 'Aarey 58',                             mgr: 'Vaishali',  premium: false },
  { name: 'Aarey Sarita No 30',                   mgr: 'Ajay',      premium: false },
  { name: 'Aasha',                                mgr: 'Vikas',     premium: false },
  { name: 'Aaysha',                               mgr: 'Divakar',   premium: false },
  { name: 'Adarsh Annapurna Veg',                 mgr: 'Satish',    premium: false },
  { name: 'Adarsh Dairy',                         mgr: 'Satish',    premium: false },
  { name: 'Adarsh Pan Bhandar',                   mgr: 'Vaishali',  premium: false },
  { name: 'Ajay MGR',                             mgr: 'Ajay',      premium: false },
  { name: 'Almed',                                mgr: 'Uday',      premium: false },
  { name: 'Alok & Manish Comunication',           mgr: 'Satish',    premium: false },
  { name: 'Amar Fast Food',                       mgr: 'Ajay',      premium: false },
  { name: 'Ambar Medical',                        mgr: 'Jeeshan',   premium: false },
  { name: 'Amber Medical',                        mgr: 'Pradeep',   premium: false },
  { name: 'Ambica Medical',                       mgr: 'Satish',    premium: false },
  { name: 'AMIN & SONS',                          mgr: 'W/S',       premium: false },
  { name: 'Amit Bar & Rest',                      mgr: 'Satish',    premium: false },
  { name: 'Anadatta Ahar Kendra',                 mgr: 'Pradeep',   premium: false },
  { name: 'Anopchand Dhulaji',                    mgr: 'Salman',    premium: false },
  { name: 'Apna Store',                           mgr: 'Divakar',   premium: false },
  { name: 'Arey Kendra BCMD',                     mgr: 'Vaishali',  premium: false },
  { name: 'Arjun Soda Water',                     mgr: 'W/S',       premium: false },
  { name: 'Arrey',                                mgr: 'Vikas',     premium: false },
  { name: 'Ashish Juice',                         mgr: 'Pradeep',   premium: false },
  { name: 'Ashok Bar',                            mgr: 'Uday',      premium: false },
  { name: 'Ashok Pan Shop',                       mgr: 'Vaishali',  premium: false },
  { name: 'Asian',                                mgr: 'Vikas',     premium: false },
  { name: 'Asian 2',                              mgr: 'Vikas',     premium: false },
  { name: 'Aslone',                               mgr: 'Vikas',     premium: false },
  { name: 'Awdesh Driver',                        mgr: 'Divakar',   premium: false },
  { name: 'Ayaan Hospitality',                    mgr: 'Vaishali',  premium: true  },
  { name: 'Babulnath Dosa',                       mgr: 'Ajay',      premium: false },
  { name: 'Bademiya Kabab',                       mgr: 'Divakar',   premium: true  },
  { name: 'Bagdadi Rest',                         mgr: 'Divakar',   premium: false },
  { name: 'Balaji Dosa',                          mgr: 'Vaishali',  premium: false },
  { name: 'Baroda',                               mgr: 'Divakar',   premium: false },
  { name: 'Bashte Shop',                          mgr: 'Satish',    premium: false },
  { name: 'Beach Candey Swiming',                 mgr: 'Salman',    premium: true  },
  { name: 'Bharat Kumar Grain Store',             mgr: 'Vaishali',  premium: false },
  { name: 'Bhaskar Stores',                       mgr: 'Vaishali',  premium: false },
  { name: 'Bhavani Vada Pav',                     mgr: 'Vaishali',  premium: false },
  { name: 'Blue Star Hospitality',                mgr: 'Vaishali',  premium: false },
  { name: 'Bogeto Café',                          mgr: 'Pradeep',   premium: false },
  { name: 'Bombay Medico',                        mgr: 'Ajay',      premium: false },
  { name: 'Café Badariya',                        mgr: 'Uday',      premium: false },
  { name: 'Café Leopold',                         mgr: 'Divakar',   premium: true  },
  { name: 'Café Shriniwas',                       mgr: 'Ajay',      premium: false },
  { name: 'Cake & Choclate',                      mgr: 'Uday',      premium: false },
  { name: 'Center Point Super Mrkt',              mgr: 'Pradeep',   premium: false },
  { name: 'Central Chana Bhandar',                mgr: 'Pradeep',   premium: false },
  { name: 'Chamoonda',                            mgr: 'Ajay',      premium: false },
  { name: 'Choudhary Driver',                     mgr: 'Uday',      premium: false },
  { name: 'Chedda Super',                         mgr: 'Vaishali',  premium: false },
  { name: 'Chetan Bhai',                          mgr: 'Vaishali',  premium: false },
  { name: 'Chedda ST',                            mgr: 'Salman',    premium: false },
  { name: 'Colaba Juicey',                        mgr: 'Divakar',   premium: true  },
  { name: 'Conveni Express (Marine)',              mgr: 'Ajay',      premium: false },
  { name: 'Conveni Express (Altamount)',           mgr: 'Vaishali',  premium: false },
  { name: 'Creative Food',                        mgr: 'Ajay',      premium: false },
  { name: 'Darshna Stores',                       mgr: 'Salman',    premium: false },
  { name: 'Deepak Store',                         mgr: 'Salman',    premium: false },
  { name: 'Delhi Bhojanalaya',                    mgr: 'Pradeep',   premium: false },
  { name: 'Estern Emporium',                      mgr: 'Ajay',      premium: false },
  { name: 'Everest',                              mgr: 'Divakar',   premium: false },
  { name: 'Everfresh Super Market (Marine)',       mgr: 'Ajay',      premium: false },
  { name: 'Everfresh Super Market (Fort)',         mgr: 'Divakar',   premium: false },
  { name: 'Famous Sharma',                        mgr: 'Satish',    premium: false },
  { name: 'Farid Gen Store',                      mgr: 'Divakar',   premium: false },
  { name: 'Fhuzan',                               mgr: 'Vikas',     premium: false },
  { name: 'Fleshiya Bar',                         mgr: 'Uday',      premium: false },
  { name: 'Food Inn',                             mgr: 'Divakar',   premium: false },
  { name: 'Fortune',                              mgr: 'Uday',      premium: false },
  { name: 'Ganesh Food',                          mgr: 'Ajay',      premium: false },
  { name: 'Ganga Jamuna',                         mgr: 'Ajay',      premium: false },
  { name: 'Geekay',                               mgr: 'Ajay',      premium: false },
  { name: 'Geeta Bhavan',                         mgr: 'Uday',      premium: false },
  { name: 'GENERAL MEDICAL LLP',                  mgr: 'Pradeep',   premium: true  },
  { name: 'General Medical LLP',                  mgr: 'Pradeep',   premium: true  },
  { name: 'Ghetto Rest',                          mgr: 'Vaishali',  premium: false },
  { name: 'GK Store',                             mgr: 'Ajay',      premium: false },
  { name: 'Golden Tea',                           mgr: 'Satish',    premium: false },
  { name: 'Good Luck Bedi Shop',                  mgr: 'Uday',      premium: false },
  { name: 'Grand Centre',                         mgr: 'Ajay',      premium: false },
  { name: 'Gujjubhai Ni Thali',                   mgr: 'Ajay',      premium: false },
  { name: 'HATTYA',                               mgr: 'Divakar',   premium: false },
  { name: 'Hayaat Plus Medical',                  mgr: 'Pradeep',   premium: true  },
  { name: 'HI Teck',                              mgr: 'Vaishali',  premium: false },
  { name: 'Hira Store',                           mgr: 'Vaishali',  premium: false },
  { name: 'Hospital Chemist',                     mgr: 'Salman',    premium: true  },
  { name: 'Hotel Ayodhya',                        mgr: 'Ajay',      premium: false },
  { name: 'Hotel Diplomat',                       mgr: 'Divakar',   premium: true  },
  { name: 'Hotel Shardha',                        mgr: 'Satish',    premium: false },
  { name: 'Hungry Table',                         mgr: 'Ajay',      premium: false },
  { name: 'J H Bindal',                           mgr: 'Uday',      premium: false },
  { name: 'Jai Hanuman',                          mgr: 'Ajay',      premium: false },
  { name: 'Jai Jawan',                            mgr: 'Ajay',      premium: false },
  { name: 'Janhit Dugdhalaya',                    mgr: 'Vivek',     premium: false },
  { name: 'Javed Stores',                         mgr: 'Divakar',   premium: false },
  { name: 'Jay Ambey',                            mgr: 'Uday',      premium: false },
  { name: 'Jijau',                                mgr: 'Ajay',      premium: false },
  { name: 'Jyoti Coldring',                       mgr: 'Vaishali',  premium: false },
  { name: 'K A COCONUT',                          mgr: 'Ajay',      premium: false },
  { name: 'Kali Prasad',                          mgr: 'Vaishali',  premium: false },
  { name: 'Kamala Catring',                       mgr: 'Pradeep',   premium: false },
  { name: 'Kapil',                                mgr: 'Divakar',   premium: false },
  { name: 'Keshavji Padamshri',                   mgr: 'Vaishali',  premium: false },
  { name: 'KGN Chinese Corner',                   mgr: 'Vaishali',  premium: false },
  { name: 'Kiran Coldring',                       mgr: 'Salman',    premium: false },
  { name: 'Kling Hospitality LLP',                mgr: 'Vaishali',  premium: false },
  { name: 'Kobe Sizzelers',                       mgr: 'Ajay',      premium: true  },
  { name: 'Kocktail International',               mgr: 'W/S',       premium: false },
  { name: 'Kokan',                                mgr: 'Vikas',     premium: false },
  { name: 'Krishna Palace Residency',             mgr: 'Pradeep',   premium: true  },
  { name: 'Krishna Super Bazar',                  mgr: 'Salman',    premium: false },
  { name: 'Krishnas Pan',                         mgr: 'Salman',    premium: false },
  { name: 'Krishnas Pharmacy',                    mgr: 'Pradeep',   premium: false },
  { name: 'Kutty Bidi',                           mgr: 'Satish',    premium: false },
  { name: 'Labde Bidi',                           mgr: 'Satish',    premium: false },
  { name: 'Lalman',                               mgr: 'Satish',    premium: false },
  { name: 'Legend Super Bazar',                   mgr: 'Salman',    premium: true  },
  { name: 'Lucky Stores',                         mgr: 'Vaishali',  premium: false },
  { name: 'M.K.Provisions',                       mgr: 'Salman',    premium: false },
  { name: 'M/S Benzer Deparment',                 mgr: 'Salman',    premium: true  },
  { name: 'MA Mahalaxmi Genral Stores',           mgr: 'Vaishali',  premium: false },
  { name: 'Maaslli Seafood',                      mgr: 'Ajay',      premium: false },
  { name: 'Mahalaxmi Canteen',                    mgr: 'Vaishali',  premium: false },
  { name: 'Mahalaxmi Dairy',                      mgr: 'Vaishali',  premium: false },
  { name: 'Mahalaxmi Fast Food',                  mgr: 'Vaishali',  premium: false },
  { name: 'Mahalaxmi Kandi Peda',                 mgr: 'Vaishali',  premium: false },
  { name: 'Maharashtra Hindu Hotel',              mgr: 'Ajay',      premium: false },
  { name: 'Mehboob',                              mgr: 'Salman',    premium: false },
  { name: 'Mahesh Milk',                          mgr: 'Vaishali',  premium: false },
  { name: 'Malabar Hill Club',                    mgr: 'Salman',    premium: true  },
  { name: 'Malti Hotels PVT',                     mgr: 'Ajay',      premium: false },
  { name: 'Manish Genral Stores',                 mgr: 'Vaishali',  premium: false },
  { name: 'Manish Stores',                        mgr: 'Salman',    premium: false },
  { name: 'Manohar Hindu Hotel',                  mgr: 'Vaishali',  premium: false },
  { name: 'Manoj Driver',                         mgr: 'Salman',    premium: false },
  { name: 'Mansuri Caterers',                     mgr: 'Divakar',   premium: true  },
  { name: 'Marteen',                              mgr: 'Divakar',   premium: false },
  { name: 'Martruchaya',                          mgr: 'Vikas',     premium: false },
  { name: 'Mavshi Snacks',                        mgr: 'Vaishali',  premium: false },
  { name: 'Meherster',                            mgr: 'Vikas',     premium: false },
  { name: 'Mehta Tea House',                      mgr: 'Ajay',      premium: false },
  { name: 'Mishra Dairy',                         mgr: 'Satish',    premium: false },
  { name: 'Morday',                               mgr: 'Vikas',     premium: false },
  { name: 'Mordern Lunch Home',                   mgr: 'Pradeep',   premium: false },
  { name: 'MS Kamala Catering Servies',           mgr: 'Pradeep',   premium: false },
  { name: 'Mumbai Bar',                           mgr: 'Uday',      premium: false },
  { name: 'Mumbai Magic',                         mgr: 'W/S',       premium: false },
  { name: 'Musa Stores',                          mgr: 'Divakar',   premium: false },
  { name: 'Nanu',                                 mgr: 'Ajay',      premium: false },
  { name: 'Narayan Dosa',                         mgr: 'Salman',    premium: false },
  { name: 'Nathulal Bhajiyawala',                 mgr: 'Satish',    premium: false },
  { name: 'National Sport Club of India',         mgr: 'Vaishali',  premium: true  },
  { name: 'New Gentelman Rest',                   mgr: 'Ajay',      premium: false },
  { name: 'New National Stores',                  mgr: 'Salman',    premium: true  },
  { name: 'New Persian Rest',                     mgr: 'Vaishali',  premium: false },
  { name: 'New Rezashah',                         mgr: 'Pradeep',   premium: false },
  { name: 'New Super Point',                      mgr: 'Uday',      premium: false },
  { name: 'New Udipi Niketan',                    mgr: 'Pradeep',   premium: false },
  { name: 'New Yash Cehmist',                     mgr: 'Pradeep',   premium: false },
  { name: 'New York Provision Store',             mgr: 'Ajay',      premium: false },
  { name: 'Nishrin Trading',                      mgr: 'Pradeep',   premium: false },
  { name: 'Nitesh',                               mgr: 'Salman',    premium: false },
  { name: 'Nutan Stores',                         mgr: 'Vaishali',  premium: true  },
  { name: 'Offer Shopiee',                        mgr: 'Divakar',   premium: false },
  { name: 'Orchid Mart',                          mgr: 'Jeeshan',   premium: false },
  { name: 'Padmaja',                              mgr: 'Uday',      premium: false },
  { name: 'Prabhakar Tea House',                  mgr: 'Vaishali',  premium: false },
  { name: 'Prashant Driver',                      mgr: 'Satish',    premium: false },
  { name: 'Pravina Snacks',                       mgr: 'Vaishali',  premium: false },
  { name: 'Press Club',                           mgr: 'Uday',      premium: false },
  { name: 'R S ENTERPRISES',                      mgr: 'W/S',       premium: false },
  { name: 'Radio Club',                           mgr: 'Divakar',   premium: false },
  { name: 'Rajaram C.D.',                         mgr: 'Divakar',   premium: false },
  { name: 'Rajat Stores',                         mgr: 'Salman',    premium: true  },
  { name: 'Rakhangi',                             mgr: 'Vikas',     premium: false },
  { name: 'Ram Ashish Juice',                     mgr: 'Pradeep',   premium: false },
  { name: 'Ramesh Enterprises',                   mgr: 'W/S',       premium: false },
  { name: 'Rashtriya Dairy',                      mgr: 'Ajay',      premium: false },
  { name: 'Regal Cinema Canteen',                 mgr: 'Divakar',   premium: true  },
  { name: 'Renuka',                               mgr: 'Uday',      premium: false },
  { name: 'Roman Stores',                         mgr: 'Vaishali',  premium: true  },
  { name: 'Royal Bombay Yatch Club',              mgr: 'Divakar',   premium: true  },
  { name: 'RSP Gourmet Foods',                    mgr: 'Ajay',      premium: true  },
  { name: 'S. K. Gupta',                          mgr: 'Vikas',     premium: false },
  { name: 'S. S. Corner',                         mgr: 'Divakar',   premium: false },
  { name: 'S.G. Rane Bidi Shop',                  mgr: 'Ajay',      premium: false },
  { name: 'S.J. Enterprises',                     mgr: 'Satish',    premium: false },
  { name: 'S.R. Shatey',                          mgr: 'Vaishali',  premium: false },
  { name: 'Sadak Shop',                           mgr: 'Ajay',      premium: false },
  { name: 'Sagar Dairy Farm',                     mgr: 'Uday',      premium: false },
  { name: 'Sagar Medical',                        mgr: 'Salman',    premium: false },
  { name: 'Sai Electrical',                       mgr: 'Salman',    premium: false },
  { name: 'Sai Krupa',                            mgr: 'Vikas',     premium: false },
  { name: 'Sai Vada Paav',                        mgr: 'Uday',      premium: false },
  { name: 'Salman MGR',                           mgr: 'Salman',    premium: false },
  { name: 'Sangeeta Gruh Udyog',                  mgr: 'Satish',    premium: false },
  { name: 'Sania Enterprises',                    mgr: 'W/S',       premium: false },
  { name: 'Sanjay Driver',                        mgr: 'Prajapati', premium: false },
  { name: 'Sankar',                               mgr: 'Salman',    premium: false },
  { name: 'Sansare',                              mgr: 'Ajay',      premium: false },
  { name: 'Santosh Sagar 7977055463',             mgr: 'Salman',    premium: true  },
  { name: 'Satkar Caterers',                      mgr: 'Pradeep',   premium: true  },
  { name: 'Shah Devji Hemraj & Co.',              mgr: 'Salman',    premium: false },
  { name: 'Shailesh Driver',                      mgr: 'Ajay',      premium: false },
  { name: 'Shalimar Hotel',                       mgr: 'Vaishali',  premium: false },
  { name: 'Shetty Genral Store',                  mgr: 'Vaishali',  premium: false },
  { name: 'Shivneri Zunka Bhakar',                mgr: 'Divakar',   premium: true  },
  { name: 'Shree Ballaleshwar',                   mgr: 'Uday',      premium: false },
  { name: 'Shree Mahalaxmi Cold',                 mgr: 'Pradeep',   premium: false },
  { name: 'Shree Samarth Hindu',                  mgr: 'Pradeep',   premium: true  },
  { name: 'Shree Samarth Hindu Hotel',            mgr: 'Pradeep',   premium: true  },
  { name: 'Shree Vrindhavan Bhuvan',              mgr: 'Satish',    premium: false },
  { name: 'Siddhi Sai',                           mgr: 'Vikas',     premium: false },
  { name: 'Siddhivinayak',                        mgr: 'Salman',    premium: false },
  { name: 'Siddu',                                mgr: 'Vikas',     premium: false },
  { name: 'SN Tailor',                            mgr: 'Uday',      premium: false },
  { name: 'Sonu Punjab Driver',                   mgr: 'Pradeep',   premium: false },
  { name: 'Sopiya College',                       mgr: 'Vaishali',  premium: false },
  { name: 'SP Gupta',                             mgr: 'W/S',       premium: false },
  { name: 'Stall No. 3',                          mgr: 'Ajay',      premium: false },
  { name: 'Stall No. 8',                          mgr: 'Ajay',      premium: false },
  { name: 'Stall No. 26',                         mgr: 'Ajay',      premium: false },
  { name: 'Stall No. 5',                          mgr: 'Ajay',      premium: false },
  { name: 'Star',                                 mgr: 'Uday',      premium: false },
  { name: 'Subhash',                              mgr: 'Vikas',     premium: false },
  { name: 'Sudama',                               mgr: 'Ajay',      premium: false },
  { name: 'Sudha Provision',                      mgr: 'Salman',    premium: false },
  { name: 'Sudha Sweets & Ice Cream',             mgr: 'Vaishali',  premium: false },
  { name: 'Sudhama',                              mgr: 'Ajay',      premium: false },
  { name: 'Sukla',                                mgr: 'Vikas',     premium: false },
  { name: 'Sumeet Coldring',                      mgr: 'Satish',    premium: false },
  { name: 'Sunil Sir',                            mgr: 'Ajay',      premium: false },
  { name: 'Sunlight',                             mgr: 'Uday',      premium: false },
  { name: 'Super Point',                          mgr: 'Uday',      premium: false },
  { name: 'Suy Monark',                           mgr: 'Vikas',     premium: false },
  { name: 'Symphony Bar & Rest',                  mgr: 'Ajay',      premium: false },
  { name: 'Tarang Restaurant',                    mgr: 'Vaishali',  premium: false },
  { name: 'Thackers Caterers',                    mgr: 'Ajay',      premium: true  },
  { name: 'The Bombay Presidency Radio Club',     mgr: 'Divakar',   premium: true  },
  { name: 'United Serices Club',                  mgr: 'Divakar',   premium: true  },
  { name: 'Urban View',                           mgr: 'Divakar',   premium: false },
  { name: 'Vaibhav Genral',                       mgr: 'Vaishali',  premium: false },
  { name: 'Vijay Tea',                            mgr: 'Divakar',   premium: false },
  { name: 'Vimal Coldring',                       mgr: 'Vaishali',  premium: false },
  { name: 'Vimal Narayan Gosavi',                 mgr: 'Pradeep',   premium: false },
  { name: 'Vinod PCO',                            mgr: 'Ajay',      premium: false },
  { name: 'Vrindhavan',                           mgr: 'Divakar',   premium: false },
  { name: 'Welcome Super',                        mgr: 'Pradeep',   premium: false },
  { name: 'Wellness Forever',                     mgr: 'Vaishali',  premium: true  },
  { name: 'West End Hotel',                       mgr: 'Uday',      premium: false },
  { name: 'Willingdon Sport Club',                mgr: 'Vaishali',  premium: true  },
  { name: 'Wilson College',                       mgr: 'Ajay',      premium: false },
  { name: 'Yaduvanshi Store',                     mgr: 'Pradeep',   premium: false },
  { name: 'Zhorashtriyan',                        mgr: 'Ajay',      premium: false },
  { name: 'Zunka Bhakar',                         mgr: 'Salman',    premium: false },
  { name: 'Musa Driver',                          mgr: 'Vaishali',  premium: false },
  { name: 'Awdesh Driver (Satish)',                mgr: 'Satish',    premium: false },
  // ── NEW entries (268-276) ─────────────────────────────
  { name: 'Cater INC',                            mgr: 'Ajay',      premium: true  },
  { name: 'New Rakhangi General',                 mgr: 'Mayur',     premium: true  },
  { name: 'New Rakhangi NX',                      mgr: 'Mayur',     premium: true  },
  { name: 'New Rakhangi 7LLP',                    mgr: 'Mayur',     premium: true  },
  { name: 'New Rakhangi Lodha',                   mgr: 'Mayur',     premium: true  },
  { name: 'New Rakhangi Omkar',                   mgr: 'Mayur',     premium: true  },
  { name: 'New Rakhangi World',                   mgr: 'Mayur',     premium: true  },
  { name: 'The Rakhangi General Stores',          mgr: 'Vikas',     premium: true  },
  { name: 'B.J.R.S',                             mgr: 'Vaishali',  premium: true  },
];

async function run() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log(' Connected to MongoDB');

    const before = await Retailer.countDocuments();
    console.log(`   Existing retailers: ${before}\n`);

    // Build bulk ops � upsert by name
    const ops = retailers.map(r => ({
      updateOne: {
        filter: { name: r.name },
        update: {
          $set: {
            managerName: r.mgr,
            isPremium:   r.premium,
            active:      true,
          },
          $setOnInsert: {
            name:    r.name,
            route:   ROUTE_MAP[r.mgr] || 'General',
            phone:   '',
            address: '',
          }
        },
        upsert: true
      }
    }));

    const result = await Retailer.bulkWrite(ops, { ordered: false });

    console.log(` Bulk upsert complete:`);
    console.log(`   Updated (matched) : ${result.matchedCount}`);
    console.log(`   Modified          : ${result.modifiedCount}`);
    console.log(`   Newly inserted    : ${result.upsertedCount}`);

    const after = await Retailer.countDocuments();
    console.log(`   Total now         : ${after}`);

    const premCount    = await Retailer.countDocuments({ isPremium: true });
    const nonPremCount = await Retailer.countDocuments({ isPremium: false });
    console.log(`\n   Premium retailers : ${premCount}`);
    console.log(`   Regular retailers : ${nonPremCount}`);

  } catch (err) {
    console.error(' Error:', err);
  } finally {
    await mongoose.disconnect();
    console.log('\n Disconnected');
  }
}

run();
