export type UkSquareApprovalStatus = "pending" | "approved";

export type UkSquareCommissionStatus = "unpaid" | "paid_pending" | "approved";

export type UkSquareBooking = {
  slNo: number;
  dob: string;
  clientName: string;
  siteNo: string;
  price: number | null;
  sqft: number | null;
  facing: string;
  realtors: string;
  toAsBooking: number | null;
  others: number | null;
  mrDKantha: number | null;
  total: number | null;
  dKantha: number | null;
  bsp: number | null;
  remarks?: string;
  /** Customer phone number. */
  phone?: string;
  /** Lead / booking reference (e.g. Existing Client, Hoarding). */
  reference?: string;
  /** Customer address. */
  address?: string;
  /** Customer date of birth (yyyy-mm-dd or dd.mm.yyyy). */
  birthDate?: string;
  /** Seed workbook rows are treated as approved when omitted. */
  status?: UkSquareApprovalStatus;
  /** Registration SR value. Defaults to 1200 for all sites. */
  srValue?: number | null;
  /** Realtor commission amount (₹). */
  realtorCommission?: number | null;
  /** Notes about the realtor commission. */
  commissionRemarks?: string;
  /** unpaid → paid_pending (Accounts) → approved (Boss). */
  commissionStatus?: UkSquareCommissionStatus;
  commissionPaidAt?: string | null;
  commissionApprovedAt?: string | null;
};

export const MAY_DAY_INDIA_BRAND = "May Day India";
export const UK_SQUARE_TITLE = "UK Square";
export const UK_SQUARE_SUBTITLE = "U K Square sites booking details (02.12.2026)";

export const UK_SQUARE_REFERENCE_OPTIONS = [
  "Existing Client",
  "Personal Data",
  "Hoarding",
  "BSP",
  "99 Acres",
  "Walk-in",
  "Existing client",
  "Personal Activity",
  "Newspaper Ad",
  "Tata Zip Marketing",
  "Agent",
  "SafeWheels Shrikanth",
  "Existing client reference",
  "Pay per click ad",
  "Website",
  "Anand Reference",
  "BSP Reference",
  "Client Reference",
  "Existing client (Kiran roy sir)",
  "Hoarding Hunsur road",
  "Hoarding Hunsuroad",
  "Kiran Roy",
  "Kiran Roy Sir",
  "Marketing (Hunsur Road)",
  "MyRealty",
  "Naveen",
  "Office Data",
  "Office data",
  "OLX ad",
  "Own data (Prabhakar Follow up )",
  "Pesonal data",
  "Referral",
  "Social Media",
] as const;

export const UK_SQUARE_BOOKINGS: UkSquareBooking[] =
[
  { slNo: 1, dob: "22.05.2026", clientName: "Krishna N", siteNo: "10", price: 3100.0, sqft: 1499.0, facing: "West", realtors: "Naveen U K", toAsBooking: 50000.0, others: 700000.0, mrDKantha: null, total: 700000.0, dKantha: null, bsp: 700000.0, reference: "Personal Activity"},
  { slNo: 2, dob: "21.05.2026", clientName: "Rekha B M", siteNo: "13", price: 3100.0, sqft: 1499.0, facing: "West", realtors: "Naveen U K & Aravind", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding"},
  { slNo: 3, dob: "28.07.2026", clientName: "Saagar M S", siteNo: "14", price: 3000.0, sqft: 1500.0, facing: "West", realtors: "Naveen U K", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Naveen"},
  { slNo: 4, dob: "26.10.2026", clientName: "D Karthik", siteNo: "15", price: 3100.0, sqft: 2113.0, facing: "West", realtors: "Naveen U K", toAsBooking: 100000.0, others: 500000.0, mrDKantha: null, total: 500000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 5, dob: "17.05.2026", clientName: "Doreswamy T D", siteNo: "19", price: 3000.0, sqft: 1200.0, facing: "East", realtors: "Anjali", toAsBooking: 50000.0, others: 2110000.0, mrDKantha: 1440000.0, total: 3550000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 6, dob: "04.07.2026", clientName: "Shankar G", siteNo: "20", price: 3300.0, sqft: 1200.0, facing: "East", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 7, dob: "04.07.2026", clientName: "Subhanbee Miduthuru", siteNo: "21", price: 3300.0, sqft: 1200.0, facing: "East", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 8, dob: "22.05.2026", clientName: "Kariappa M A", siteNo: "22", price: 3200.0, sqft: 1200.0, facing: "East", realtors: "Arjun & Chaithra", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Personal Data"},
  { slNo: 9, dob: "23.05.2026", clientName: "Dakshina Murthy M", siteNo: "23", price: 3200.0, sqft: 1200.0, facing: "East", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 10, dob: "15.05.2026", clientName: "Prasanna C K", siteNo: "24", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Naveen U K", toAsBooking: 50000.0, others: 500000.0, mrDKantha: null, total: 500000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 11, dob: "16.05.2026", clientName: "Deepika K", siteNo: "25", price: 2950.0, sqft: 1200.0, facing: "East", realtors: "Ramya", toAsBooking: 50000.0, others: 2050000.0, mrDKantha: 1440000.0, total: 3490000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 12, dob: "15.05.2026", clientName: "Prasanna C K", siteNo: "26", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Naveen U K", toAsBooking: 50000.0, others: 500000.0, mrDKantha: null, total: 500000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 13, dob: "20.05.2026", clientName: "Krishna N", siteNo: "27", price: 3200.0, sqft: 1200.0, facing: "East", realtors: "Naveen U K", toAsBooking: 50000.0, others: 700000.0, mrDKantha: null, total: 700000.0, dKantha: null, bsp: 700000.0, reference: "Pesonal data"},
  { slNo: 14, dob: "15.05.2026", clientName: "Preethu S", siteNo: "28", price: 2950.0, sqft: 1200.0, facing: "East", realtors: "Akshay & Jayanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing client"},
  { slNo: 15, dob: "17.05.2026", clientName: "Nithin Kumar Kunjathaya", siteNo: "29", price: 3100.0, sqft: 1200.0, facing: "East", realtors: "Abhishek", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "99 Acres"},
  { slNo: 16, dob: "15.05.2026", clientName: "Nandhakishor D", siteNo: "30", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Naveen U K", toAsBooking: 50000.0, others: 500000.0, mrDKantha: null, total: 500000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 17, dob: "27.05.2026", clientName: "Koneri Sridhara Sumanth", siteNo: "31", price: 3400.0, sqft: 1255.0, facing: "East", realtors: "Vasanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Agent"},
  { slNo: 18, dob: "14.05.2026", clientName: "Arun Kumar S L", siteNo: "32", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Ramya", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing client"},
  { slNo: 19, dob: "15.05.2026", clientName: "Praveen Kumar V C", siteNo: "34", price: 3250.0, sqft: 1993.0, facing: "North East", realtors: "Chethan & Suresh", toAsBooking: 50000.0, others: null, mrDKantha: 500000.0, total: 500000.0, dKantha: null, bsp: 0.0, reference: "Tata Zip Marketing"},
  { slNo: 20, dob: "15.05.2026", clientName: "Preethi S", siteNo: "35", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Chethan & Suresh", toAsBooking: 50000.0, others: null, mrDKantha: 500000.0, total: 500000.0, dKantha: null, bsp: 0.0, reference: "Tata Zip Marketing"},
  { slNo: 21, dob: "15.05.2026", clientName: "Kriya Sunil Shah", siteNo: "36", price: 2950.0, sqft: 1200.0, facing: "East", realtors: "Abhishek", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing client"},
  { slNo: 22, dob: "15.05.2026", clientName: "Sushmitha K M", siteNo: "37", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Yathish & Chethan", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Tata Zip Marketing"},
  { slNo: 23, dob: "22.06.2026", clientName: "Avinash G M", siteNo: "38", price: 3500.0, sqft: 1426.0, facing: "South East", realtors: "Prasanna", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding"},
  { slNo: 24, dob: "15.06.2026", clientName: "M V Vedavyas", siteNo: "39", price: 3520.0, sqft: 1888.0, facing: "South West", realtors: "Hemanth & Aravind", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Walk-in"},
  { slNo: 25, dob: "17.05.2026", clientName: "Vijeth B R", siteNo: "40", price: 3100.0, sqft: 1200.0, facing: "West", realtors: "Prasanna & Suresh", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding"},
  { slNo: 26, dob: "16.05.2026", clientName: "Nandhakishor D", siteNo: "41", price: 2850.0, sqft: 1200.0, facing: "West", realtors: "Naveen U K", toAsBooking: 50000.0, others: 500000.0, mrDKantha: null, total: 500000.0, dKantha: null, bsp: 500000.0, reference: "Personal Activity"},
  { slNo: 27, dob: "17.06.2026", clientName: "Binka Gowda M S", siteNo: "42", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Prasanna", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Personal Data"},
  { slNo: 28, dob: "15.05.2026", clientName: "Praveen Kumar V C", siteNo: "43", price: 3250.0, sqft: 1993.0, facing: "North West", realtors: "Chethan & Suresh", toAsBooking: 50000.0, others: null, mrDKantha: 500000.0, total: 500000.0, dKantha: null, bsp: 0.0, reference: "Tata Zip Marketing"},
  { slNo: 29, dob: "17.05.2026", clientName: "Nikhil B V", siteNo: "44", price: 3250.0, sqft: 1626.0, facing: "South West", realtors: "Prakash & Vasanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Newspaper Ad"},
  { slNo: 30, dob: "17.05.2026", clientName: "Manjunatha", siteNo: "45", price: 3100.0, sqft: 1200.0, facing: "West", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 31, dob: "15.05.2026", clientName: "Nandhakishor D", siteNo: "46", price: 2850.0, sqft: 1200.0, facing: "West", realtors: "Naveen U K", toAsBooking: 50000.0, others: 500000.0, mrDKantha: null, total: 500000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 32, dob: "17.05.2026", clientName: "Ravikumar Y M", siteNo: "47", price: 3100.0, sqft: 1200.0, facing: "West", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 33, dob: "15.05.2026", clientName: "Prasanna C K", siteNo: "48", price: 2850.0, sqft: 1200.0, facing: "West", realtors: "Naveen U K", toAsBooking: 50000.0, others: 500000.0, mrDKantha: null, total: 500000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 34, dob: "17.05.2026", clientName: "Ramya Shree", siteNo: "49", price: 3100.0, sqft: 1200.0, facing: "West", realtors: "Arjun & Chethan", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Social Media"},
  { slNo: 35, dob: "15.05.2026", clientName: "Nandhakishor D", siteNo: "50", price: 2850.0, sqft: 1200.0, facing: "West", realtors: "Naveen U K", toAsBooking: 50000.0, others: 500000.0, mrDKantha: null, total: 500000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 36, dob: "18.09.2026", clientName: "Naveen Kumar Sivanna", siteNo: "51", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Vasanth & Sanjay", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 37, dob: "20.05.2026", clientName: "Girish N V", siteNo: "52", price: 3100.0, sqft: 1200.0, facing: "West", realtors: "Krishna Murthy", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Personal Data"},
  { slNo: 38, dob: "22.05.2026", clientName: "Rohit Shankar", siteNo: "53", price: 3150.0, sqft: 1200.0, facing: "West", realtors: "Ramya", toAsBooking: 50000.0, others: 2300000.0, mrDKantha: 1440000.0, total: 3740000.0, dKantha: 250000.0, bsp: 0.0, reference: "Agent"},
  { slNo: 39, dob: "19.05.2026", clientName: "Arun Kumar S L", siteNo: "54", price: 3100.0, sqft: 1200.0, facing: "West", realtors: "Ramya", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 40, dob: "06.07.2026", clientName: "Sangeetha S", siteNo: "55", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Naveen U K", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Personal Activity"},
  { slNo: 41, dob: "29.05.2026", clientName: "Srinivas H J", siteNo: "56", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Naveen U K", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 42, dob: "31.05.2026", clientName: "Santhosh Kumar K", siteNo: "57", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 43, dob: "03.06.2026", clientName: "Shreerashmi H B", siteNo: "58", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Ramya", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 44, dob: "30.06.2026", clientName: "Karthik Tiwari S", siteNo: "59", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Abhishek", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 45, dob: "04.10.2026", clientName: "Arun Kumar S L", siteNo: "60", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Ramya", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 46, dob: "13.05.2026", clientName: "Meghashree P", siteNo: "66", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Prakash", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Own data (Prabhakar Follow up )"},
  { slNo: 47, dob: "24.05.2026", clientName: "Lakshminarayana", siteNo: "67", price: 3400.0, sqft: 1200.0, facing: "East", realtors: "Prakash & Yathish", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 48, dob: "23.05.2026", clientName: "Murthy D R", siteNo: "68", price: 3400.0, sqft: 1200.0, facing: "East", realtors: "Vasanth & Naveen J", toAsBooking: 50000.0, others: 2590000.0, mrDKantha: 1440000.0, total: 4030000.0, dKantha: 250000.0, bsp: 0.0, reference: "Newspaper Ad"},
  { slNo: 49, dob: "15.05.2026", clientName: "Ashwini Kumari H S", siteNo: "69", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Chethan & Suresh", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Tata Zip Marketing"},
  { slNo: 50, dob: "15.05.2026", clientName: "H Swamy", siteNo: "70", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Akshay", toAsBooking: 50000.0, others: null, mrDKantha: 500000.0, total: 500000.0, dKantha: null, bsp: 0.0, reference: "Existing Client"},
  { slNo: 51, dob: "16.05.2026", clientName: "Ravikumara N", siteNo: "71", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 52, dob: "15.05.2026", clientName: "Vinay K M", siteNo: "72", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 53, dob: "15.05.2026", clientName: "Nandhakishor D", siteNo: "73", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Naveen U K", toAsBooking: 50000.0, others: 500000.0, mrDKantha: null, total: 500000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 54, dob: "15.05.2026", clientName: "Jayakumar C A", siteNo: "74", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Dhatri", toAsBooking: 0.0, others: 1000000.0, mrDKantha: null, total: 1000000.0, dKantha: null, bsp: 1000000.0, reference: "Personal Activity"},
  { slNo: 55, dob: "15.05.2026", clientName: "Preethu S", siteNo: "75", price: 2950.0, sqft: 1200.0, facing: "East", realtors: "Akshay & Jayanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing client"},
  { slNo: 56, dob: "16.05.2026", clientName: "Anilkumar S", siteNo: "76", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 57, dob: "15.05.2026", clientName: "Puttaraju T", siteNo: "77", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 58, dob: "15.05.2026", clientName: "Kavitha M K", siteNo: "78", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 59, dob: "15.05.2026", clientName: "Suresh R", siteNo: "81", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Chethan & Suresh", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Tata Zip Marketing"},
  { slNo: 60, dob: "14.05.2026", clientName: "Anitha B P", siteNo: "82", price: 3000.0, sqft: 1200.0, facing: "East", realtors: "Ramya & Jayanth", toAsBooking: 50000.0, others: 2110000.0, mrDKantha: 1440000.0, total: 3550000.0, dKantha: 250000.0, bsp: 0.0, reference: "99 Acres"},
  { slNo: 61, dob: "15.05.2026", clientName: "Sowjanya D V", siteNo: "83", price: 3250.0, sqft: 1200.0, facing: "South East", realtors: "Akshay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing client"},
  { slNo: 62, dob: "17.05.2026", clientName: "Ravi R", siteNo: "84", price: 3250.0, sqft: 1208.0, facing: "South West", realtors: "Prakash & Vasanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Newspaper Ad"},
  { slNo: 63, dob: "18.05.2026", clientName: "Asha N", siteNo: "85", price: 3100.0, sqft: 1200.0, facing: "West", realtors: "Prakash & Vasanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Newspaper Ad"},
  { slNo: 64, dob: "18.05.2026", clientName: "Sharath Kumar M P", siteNo: "86", price: 3100.0, sqft: 1200.0, facing: "West", realtors: "Prakash & Chethan", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 65, dob: "14.07.2026", clientName: "Sunita Umesh Chikkannanavar", siteNo: "87", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Abhishek", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding"},
  { slNo: 66, dob: "31.07.2026", clientName: "Yuvaraj B S", siteNo: "88", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Abhishek", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 1440000.0, total: 1690000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 67, dob: "06.09.2026", clientName: "Prashanth D", siteNo: "89", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Akshay & Hrithik", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 68, dob: "30.07.2026", clientName: "Suraj Dandavatimath", siteNo: "90", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Akshay & Hrithik", toAsBooking: 50000.0, others: 2350000.0, mrDKantha: 1440000.0, total: 3790000.0, dKantha: null, bsp: 0.0, reference: "Pay per click ad"},
  { slNo: 69, dob: "31.06.2026", clientName: "M R Chandra Shekar", siteNo: "91", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Hemanth & Dhanush", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding"},
  { slNo: 70, dob: "16.10.2026", clientName: "Mahesh K G", siteNo: "92", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Akshay", toAsBooking: 100000.0, others: null, mrDKantha: null, total: 0.0, dKantha: null, bsp: 0.0, reference: "Existing Client"},
  { slNo: 71, dob: "27.07.2026", clientName: "M G Hrishikesh", siteNo: "93", price: 3150.0, sqft: 1200.0, facing: "West", realtors: "Prakash", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Personal Activity"},
  { slNo: 72, dob: "09.08.2026", clientName: "R Koushik", siteNo: "94", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Chethan & Yathish", toAsBooking: 50000.0, others: 200000.0, mrDKantha: 200000.0, total: 400000.0, dKantha: 300000.0, bsp: -100000.0, reference: "Existing client reference"},
  { slNo: 73, dob: "09.08.2026", clientName: "Yashaswini", siteNo: "95", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Chethan & Yathish", toAsBooking: 50000.0, others: 200000.0, mrDKantha: 200000.0, total: 400000.0, dKantha: 300000.0, bsp: -100000.0, reference: "Existing client reference"},
  { slNo: 74, dob: "06.08.2026", clientName: "Varsha M M", siteNo: "96", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Akshay & Jayanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding"},
  { slNo: 75, dob: "09.08.2026", clientName: "Vijay K N", siteNo: "97", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Chethan & Yathish", toAsBooking: 50000.0, others: null, mrDKantha: 400000.0, total: 400000.0, dKantha: 100000.0, bsp: -100000.0, reference: "Existing Client"},
  { slNo: 76, dob: "26.08.2026", clientName: "Arun Kumar S L", siteNo: "99", price: 3150.0, sqft: 1200.0, facing: "West", realtors: "Ramya", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 77, dob: "22.08.2026", clientName: "K Suresh Kumar", siteNo: "105", price: 3300.0, sqft: 1342.0, facing: "East", realtors: "Prasanna", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "99 Acres"},
  { slNo: 78, dob: "22.05.2026", clientName: "Krishna N", siteNo: "118", price: 3200.0, sqft: 1200.0, facing: "East", realtors: "Naveen U K", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Personal Activity"},
  { slNo: 79, dob: "26.05.2026", clientName: "Dr Madaiah", siteNo: "121", price: 3200.0, sqft: 1200.0, facing: "West", realtors: "Hemanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Walk-in"},
  { slNo: 80, dob: "21.06.2026", clientName: "B S Jaya", siteNo: "125", price: 3740.0, sqft: 1329.0, facing: "South East", realtors: "Naveen U K", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Personal Data"},
  { slNo: 81, dob: "18.06.2026", clientName: "Sushmashree", siteNo: "128", price: 3200.0, sqft: 1276.0, facing: "West", realtors: "Hemanth & Dhanush", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Newspaper Ad"},
  { slNo: 82, dob: "29.05.2026", clientName: "Bheemesh N", siteNo: "129", price: 3300.0, sqft: 1286.0, facing: "East Odd", realtors: "Ramya", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Client Reference"},
  { slNo: 83, dob: "25.05.2026", clientName: "Sachin H M", siteNo: "130", price: 3400.0, sqft: 1200.0, facing: "East", realtors: "Hemanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding"},
  { slNo: 84, dob: "30.05.2026", clientName: "Abhinav Prabhu", siteNo: "131", price: 3800.0, sqft: 1232.0, facing: "South-East Odd", realtors: "Sanjay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "99 Acres"},
  { slNo: 85, dob: "12.06.2026", clientName: "Hemantha Kumara S", siteNo: "132", price: 3680.0, sqft: 1293.0, facing: "South West", realtors: "Prakash", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Walk-in"},
  { slNo: 86, dob: "12.06.2026", clientName: "Hemantha Kumara S", siteNo: "136", price: 3800.0, sqft: 1232.0, facing: "South East", realtors: "Prakash", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Walk-in"},
  { slNo: 87, dob: "31.05.2026", clientName: "Raghavendra M", siteNo: "137", price: 3200.0, sqft: 1200.0, facing: "South", realtors: "Prakash", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Personal Activity"},
  { slNo: 88, dob: "25.05.2026", clientName: "Shiva Shankara B Y", siteNo: "138", price: 3680.0, sqft: 2012.0, facing: "South West", realtors: "Hrithik & Bipin", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 400000.0, total: 650000.0, dKantha: 100000.0, bsp: 150000.0, reference: "Office Data"},
  { slNo: 89, dob: "25.05.2026", clientName: "Shiva Shankara B Y/ Nagarathna M P", siteNo: "140", price: 3750.0, sqft: 1603.0, facing: "North West", realtors: "Hrithik & Bipin", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 400000.0, total: 650000.0, dKantha: 100000.0, bsp: 150000.0, reference: "Office data"},
  { slNo: 90, dob: "26.05.2026", clientName: "Dr Madaiah / \nDheemanth M", siteNo: "143", price: 3400.0, sqft: 1200.0, facing: "North", realtors: "Hemanth", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Walk-in"},
  { slNo: 91, dob: "22.05.2026", clientName: "Yogesh Kumar R", siteNo: "144", price: 3200.0, sqft: 1200.0, facing: "North", realtors: "Dhatri", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "BSP Reference"},
  { slNo: 92, dob: "05.06.2026", clientName: "Praveen Kumar D / keerthana D", siteNo: "145", price: 3350.0, sqft: 1200.0, facing: "North", realtors: "Sanjay & Prasanna", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "99 Acres"},
  { slNo: 93, dob: "22.05.2026", clientName: "Shivappa", siteNo: "147", price: 3200.0, sqft: 1200.0, facing: "North", realtors: "Ramya", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Agent"},
  { slNo: 94, dob: "22.05.2026", clientName: "Rayappa Dhareppa Ganiger", siteNo: "148", price: 3200.0, sqft: 1200.0, facing: "North", realtors: "Ramya", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Agent"},
  { slNo: 95, dob: "06.07.2026", clientName: "N R Uthare", siteNo: "149", price: 3400.0, sqft: 1200.0, facing: "North", realtors: "Abhishek", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 96, dob: "09.06.2026", clientName: "Shiva Shankara N", siteNo: "150", price: 3300.0, sqft: 1200.0, facing: "North", realtors: "Chethan & Suresh", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 97, dob: "15.05.2026", clientName: "Sweekruthi", siteNo: "151", price: 2900.0, sqft: 1200.0, facing: "East", realtors: "Chethan & Suresh", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding Hunsuroad"},
  { slNo: 98, dob: "15.05.2026", clientName: "Bhavana M S", siteNo: "152", price: 3250.0, sqft: 1232.0, facing: "North East", realtors: "Chethan & Suresh", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding Hunsur road"},
  { slNo: 99, dob: "10.05.2026", clientName: "Prasad Nandini", siteNo: "153", price: 3075.0, sqft: 1594.0, facing: "North West", realtors: "Naveen U K", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 100, dob: "10.05.2026", clientName: "Prasad Nandini", siteNo: "154", price: 3125.0, sqft: 1585.0, facing: "North East", realtors: "Naveen U K", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 101, dob: "12.06.2026", clientName: "Ravi H E", siteNo: "157", price: 3300.0, sqft: 1693.0, facing: "East", realtors: "Anjali & Chethan", toAsBooking: 50000.0, others: 150000.0, mrDKantha: 350000.0, total: 500000.0, dKantha: 150000.0, bsp: 0.0, reference: "Personal Data"},
  { slNo: 102, dob: "24.05.2026", clientName: "Shankara M D", siteNo: "158", price: 3250.0, sqft: 1562.0, facing: "East", realtors: "Naveen U K", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 103, dob: "30.06.2026", clientName: "M V Vedavyas", siteNo: "159", price: 3740.0, sqft: 2111.0, facing: "South East", realtors: "Hemanth & Aravind", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Walk-in"},
  { slNo: 104, dob: "15.05.2026", clientName: "MallikarjunaSwamy S", siteNo: "182", price: 3700.0, sqft: 1200.0, facing: "East", realtors: "Arjun", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 105, dob: "23.11.2026", clientName: "M Narayanswamy", siteNo: "183", price: 3700.0, sqft: 1200.0, facing: "East", realtors: "Ramya & Dhanush", toAsBooking: 100000.0, others: null, mrDKantha: 250000.0, total: 250000.0, dKantha: null, bsp: 0.0, reference: "99 Acres"},
  { slNo: 106, dob: "05.10.2026", clientName: "Sandesh M C\n(Santhosh Fabricator)", siteNo: "184", price: 3800.0, sqft: 1200.0, facing: "East", realtors: "BSP", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "BSP"},
  { slNo: 107, dob: "17.06.2026", clientName: "Harshith D", siteNo: "185", price: 3700.0, sqft: 1496.0, facing: "East", realtors: "Hemanth & Sanjay", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "99 Acres"},
  { slNo: 108, dob: "14.10.2026", clientName: "Santhosh Fabricator", siteNo: "186", price: 3600.0, sqft: 1200.0, facing: "East", realtors: "BSP", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "BSP"},
  { slNo: 109, dob: "19.11.2026", clientName: "Shreyas", siteNo: "187", price: 3750.0, sqft: 1200.0, facing: "East", realtors: "Anjali & Suresh", toAsBooking: 100000.0, others: null, mrDKantha: null, total: 0.0, dKantha: null, bsp: 0.0, reference: "Referral"},
  { slNo: 110, dob: "16.09.2026", clientName: "Jaishankar B P", siteNo: "188", price: 3800.0, sqft: 1200.0, facing: "East", realtors: "Prakash", toAsBooking: 100000.0, others: 500000.0, mrDKantha: 500000.0, total: 1000000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 111, dob: "16.09.2026", clientName: "Ravishankar B P", siteNo: "189", price: 3800.0, sqft: 1200.0, facing: "East", realtors: "Prakash", toAsBooking: 100000.0, others: 3020000.0, mrDKantha: 1440000.0, total: 4460000.0, dKantha: null, bsp: 0.0, reference: "Personal Data"},
  { slNo: 112, dob: "16.09.2026", clientName: "Ravishankar B P", siteNo: "190", price: 4400.0, sqft: 1386.0, facing: "North East Corner", realtors: "Prakash", toAsBooking: 100000.0, others: 500000.0, mrDKantha: 500000.0, total: 1000000.0, dKantha: null, bsp: 500000.0, reference: "Personal Data"},
  { slNo: 113, dob: "30.11.2026", clientName: "Ranjith D S", siteNo: "192", price: 3500.0, sqft: 1200.0, facing: "West", realtors: "Sanjay & Hemanth", toAsBooking: 100000.0, others: null, mrDKantha: null, total: null, dKantha: null, bsp: 0.0, reference: "Personal Data"},
  { slNo: 114, dob: "12.11.2026", clientName: "Manjunath B S", siteNo: "193", price: 3500.0, sqft: 1200.0, facing: "West", realtors: "Naveen U K", toAsBooking: 100000.0, others: 400000.0, mrDKantha: 500000.0, total: 900000.0, dKantha: null, bsp: 400000.0, reference: "Personal Data"},
  { slNo: 115, dob: "14.11.2026", clientName: "Rashmi R", siteNo: "197", price: 3500.0, sqft: 1200.0, facing: "West", realtors: "Chethan & Aravind", toAsBooking: 100000.0, others: null, mrDKantha: null, total: 0.0, dKantha: null, bsp: 0.0, reference: "Anand Reference"},
  { slNo: 116, dob: "11.11.2026", clientName: "A D S Santhana Krishnan", siteNo: "203", price: 3700.0, sqft: 1500.0, facing: "East", realtors: "Abhishek", toAsBooking: 100000.0, others: 1750000.0, mrDKantha: 1800000.0, total: 3550000.0, dKantha: 250000.0, bsp: 1500000.0, reference: "Hoarding"},
  { slNo: 117, dob: "06.11.2026", clientName: "Jayalakshmi", siteNo: "205", price: 3700.0, sqft: 1500.0, facing: "East", realtors: "Hemanth", toAsBooking: 100000.0, others: 500000.0, mrDKantha: 180000.0, total: 680000.0, dKantha: 320000.0, bsp: 180000.0, reference: "Pay per click ad"},
  { slNo: 118, dob: "29.05.2026", clientName: "Prakruthi B S", siteNo: "207", price: 3650.0, sqft: 1500.0, facing: "East", realtors: "Abhishek & Chaithra", toAsBooking: 50000.0, others: 3625000.0, mrDKantha: 1800000.0, total: 5425000.0, dKantha: 250000.0, bsp: 0.0, reference: "MyRealty"},
  { slNo: 119, dob: "07.11.2026", clientName: "Shilpashree S N", siteNo: "210", price: 3500.0, sqft: 1200.0, facing: "West", realtors: "Yathish", toAsBooking: 100000.0, others: null, mrDKantha: 250000.0, total: 250000.0, dKantha: null, bsp: 0.0, reference: "Existing Client"},
  { slNo: 120, dob: "04.11.2026", clientName: "Shantha Kumar S", siteNo: "211", price: 3500.0, sqft: 1200.0, facing: "West", realtors: "Hrithik", toAsBooking: 100000.0, others: 650000.0, mrDKantha: 250000.0, total: 900000.0, dKantha: 250000.0, bsp: 400000.0, reference: "Hoarding"},
  { slNo: 121, dob: "11.11.2026", clientName: "Harshaveni L", siteNo: "212", price: 3500.0, sqft: 1200.0, facing: "West", realtors: "Hemanth & Hrithik", toAsBooking: 100000.0, others: null, mrDKantha: null, total: 0.0, dKantha: null, bsp: 0.0, reference: "OLX ad"},
  { slNo: 122, dob: "10.11.2026", clientName: "Darshan L", siteNo: "213", price: 3500.0, sqft: 1200.0, facing: "West", realtors: "Abhishek", toAsBooking: 100000.0, others: 500000.0, mrDKantha: 500000.0, total: 1000000.0, dKantha: null, bsp: 500000.0, reference: "Hoarding"},
  { slNo: 123, dob: "22.11.2026", clientName: "Chethan K", siteNo: "214", price: 3500.0, sqft: 1200.0, facing: "West", realtors: "Abhishek & Yathish", toAsBooking: 100000.0, others: null, mrDKantha: null, total: 0.0, dKantha: null, bsp: 0.0, reference: "Agent"},
  { slNo: 124, dob: "18.10.2026", clientName: "Paramesha K", siteNo: "215", price: 3650.0, sqft: 1200.0, facing: "West", realtors: "Hrithik", toAsBooking: 100000.0, others: 1000000.0, mrDKantha: 250000.0, total: 1250000.0, dKantha: 250000.0, bsp: 750000.0, reference: "Existing Client"},
  { slNo: 125, dob: "21.09.2026", clientName: "Maram Reddy Jahnavi", siteNo: "217", price: 4363.0, sqft: 1146.0, facing: "North East", realtors: "Naveen U K", toAsBooking: 100000.0, others: 650000.0, mrDKantha: 250000.0, total: 900000.0, dKantha: 250000.0, bsp: 400000.0, reference: "Existing client"},
  { slNo: 126, dob: "05.10.2026", clientName: "Ambika G M", siteNo: "218", price: 3900.0, sqft: 600.0, facing: "East", realtors: "Naveen U K", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 720000.0, total: 970000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing client"},
  { slNo: 127, dob: "05.10.2026", clientName: "Shankara M D", siteNo: "219", price: 3900.0, sqft: 600.0, facing: "East", realtors: "Naveen U K", toAsBooking: 100000.0, others: 400000.0, mrDKantha: 500000.0, total: 900000.0, dKantha: null, bsp: 400000.0, reference: "Existing client"},
  { slNo: 128, dob: "05.10.2026", clientName: "Smitha M", siteNo: "224", price: 3900.0, sqft: 600.0, facing: "East", realtors: "Ramya", toAsBooking: 100000.0, others: 425000.0, mrDKantha: 75000.0, total: 500000.0, dKantha: 425000.0, bsp: 0.0, reference: "Newspaper Ad"},
  { slNo: 129, dob: "05.10.2026", clientName: "Mahadeva", siteNo: "226", price: 3900.0, sqft: 600.0, facing: "East", realtors: "Yathish", toAsBooking: 100000.0, others: 1516100.0, mrDKantha: 720000.0, total: 2236100.0, dKantha: 425000.0, bsp: 0.0, reference: "SafeWheels Shrikanth"},
  { slNo: 130, dob: "07.10.2026", clientName: "Divya", siteNo: "227", price: 4000.0, sqft: 600.0, facing: "East", realtors: "Yathish", toAsBooking: 100000.0, others: 625000.0, mrDKantha: 75000.0, total: 700000.0, dKantha: 425000.0, bsp: 200000.0, reference: "SafeWheels Shrikanth"},
  { slNo: 131, dob: "05.10.2026", clientName: "Charan B S", siteNo: "228", price: 3900.0, sqft: 600.0, facing: "East", realtors: "Yathish", toAsBooking: 100000.0, others: 426000.0, mrDKantha: 720000.0, total: 1146000.0, dKantha: 426000.0, bsp: 0.0, reference: "SafeWheels Shrikanth"},
  { slNo: 132, dob: "20.09.2026", clientName: "Neena Lewnis Pereira", siteNo: "229", price: 3950.0, sqft: 600.0, facing: "East", realtors: "Akshay & Sanjay", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "BSP"},
  { slNo: 133, dob: "21.09.2026", clientName: "Neena Lewnis Pereira", siteNo: "230", price: 3950.0, sqft: 600.0, facing: "East", realtors: "Akshay & Sanjay", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "BSP"},
  { slNo: 134, dob: "01.10.2026", clientName: "T B Dharanesh", siteNo: "231", price: 4000.0, sqft: 600.0, facing: "East", realtors: "Anjali", toAsBooking: 100000.0, others: 100000.0, mrDKantha: 75000.0, total: 175000.0, dKantha: 425000.0, bsp: -325000.0, reference: "Personal Data"},
  { slNo: 135, dob: "13.09.2026", clientName: "Lavanya K N", siteNo: "232", price: 3900.0, sqft: 608.0, facing: "East", realtors: "Yathish", toAsBooking: 100000.0, others: null, mrDKantha: 75000.0, total: 75000.0, dKantha: null, bsp: 0.0, reference: "99 Acres"},
  { slNo: 136, dob: "13.09.2026", clientName: "Lavanya K N", siteNo: "233", price: 4000.0, sqft: 620.0, facing: "East", realtors: "Yathish", toAsBooking: 100000.0, others: null, mrDKantha: 75000.0, total: 75000.0, dKantha: null, bsp: 0.0, reference: "99 Acres"},
  { slNo: 137, dob: "31.07.2026", clientName: "Madhavi F Hooli", siteNo: "234", price: 3900.0, sqft: 631.0, facing: "East", realtors: "Hemanth & Sanjay", toAsBooking: 100000.0, others: 424280.0, mrDKantha: 75720.0, total: 500000.0, dKantha: 424280.0, bsp: 0.0, reference: "Hoarding"},
  { slNo: 138, dob: "12.09.2026", clientName: "Harish D", siteNo: "235", price: 4000.0, sqft: 643.0, facing: "East", realtors: "Hemanth & Sanjay", toAsBooking: 100000.0, others: 400000.0, mrDKantha: 500000.0, total: 900000.0, dKantha: null, bsp: 400000.0, reference: "Existing Client"},
  { slNo: 139, dob: "21.09.2026", clientName: "Rashmi T S", siteNo: "236", price: 3900.0, sqft: 655.0, facing: "East", realtors: "Arjun & Hrithik", toAsBooking: 100000.0, others: null, mrDKantha: 400000.0, total: 400000.0, dKantha: 100000.0, bsp: -100000.0, reference: "Website"},
  { slNo: 140, dob: "06.09.2026", clientName: "Harshith D", siteNo: "237", price: 4000.0, sqft: 667.0, facing: "East", realtors: "Hemanth & Sanjay", toAsBooking: 100000.0, others: 400000.0, mrDKantha: 500000.0, total: 900000.0, dKantha: 0.0, bsp: 400000.0, reference: "Existing Client"},
  { slNo: 141, dob: "11.09.2026", clientName: "L Chaluvarayi", siteNo: "238", price: 3900.0, sqft: 678.0, facing: "East", realtors: "Aravind", toAsBooking: 100000.0, others: 1730600.0, mrDKantha: 813600.0, total: 2544200.0, dKantha: -313600.0, bsp: 0.0, reference: "Personal Data"},
  { slNo: 142, dob: "09.09.2026", clientName: "L Chaluvarayi", siteNo: "239", price: 4500.0, sqft: 1047.0, facing: "South East", realtors: "Aravind", toAsBooking: 100000.0, others: 650000.0, mrDKantha: 250000.0, total: 900000.0, dKantha: 250000.0, bsp: 400000.0, reference: "Personal Data"},
  { slNo: 143, dob: "31.10.2026", clientName: "Prasanna C K", siteNo: "240", price: 4400.0, sqft: 1200.0, facing: "South West", realtors: "Naveen U K", toAsBooking: 100000.0, others: 1000000.0, mrDKantha: 250000.0, total: 1250000.0, dKantha: null, bsp: 1000000.0, reference: "Personal Data"},
  { slNo: 144, dob: "31.10.2026", clientName: "M V Vedavyas", siteNo: "241", price: 4000.0, sqft: 1200.0, facing: "West", realtors: "Hemanth & Aravind", toAsBooking: 100000.0, others: 250000.0, mrDKantha: null, total: 250000.0, dKantha: null, bsp: 250000.0, reference: "Existing Client"},
  { slNo: 145, dob: "31.10.2026", clientName: "Bharathi H Honyal", siteNo: "242", price: 4000.0, sqft: 1200.0, facing: "West", realtors: "Naveen U K", toAsBooking: 100000.0, others: 1350000.0, mrDKantha: 100000.0, total: 1450000.0, dKantha: null, bsp: 1350000.0, reference: "Existing Client"},
  { slNo: 146, dob: "25.11.2026", clientName: "Sandya K", siteNo: "243", price: 4000.0, sqft: 1200.0, facing: "West", realtors: "Hrithik", toAsBooking: 100000.0, others: null, mrDKantha: null, total: 0.0, dKantha: null, bsp: 0.0, reference: "Walk-in"},
  { slNo: 147, dob: "31.10.2026", clientName: "Sowmya Shashank", siteNo: "244", price: 4000.0, sqft: 1200.0, facing: "West", realtors: "Hrithik", toAsBooking: 100000.0, others: null, mrDKantha: 1400000.0, total: 1400000.0, dKantha: null, bsp: 0.0, reference: "Kiran Roy"},
  { slNo: 148, dob: "31.10.2026", clientName: "Manju B P", siteNo: "245", price: 4000.0, sqft: 1200.0, facing: "West", realtors: "Hemanth", toAsBooking: 100000.0, others: 3260000.0, mrDKantha: 1440000.0, total: 4700000.0, dKantha: null, bsp: 0.0, reference: "Walk-in"},
  { slNo: 149, dob: "02.11.2026", clientName: "K R Dushyanth Kumar", siteNo: "246", price: 4000.0, sqft: 1200.0, facing: "West", realtors: "Chethan & Prasanna", toAsBooking: 100000.0, others: 600000.0, mrDKantha: 500000.0, total: 1100000.0, dKantha: null, bsp: 600000.0, reference: "Marketing (Hunsur Road)"},
  { slNo: 150, dob: "02.11.2026", clientName: "Sujatha M T", siteNo: "248", price: 4000.0, sqft: 1200.0, facing: "West", realtors: "Chethan & Prasanna", toAsBooking: 100000.0, others: null, mrDKantha: 1000000.0, total: 1000000.0, dKantha: null, bsp: 0.0, reference: "99 Acres"},
  { slNo: 151, dob: "01.11.2026", clientName: "Girish G S", siteNo: "249", price: 4000.0, sqft: 1200.0, facing: "West", realtors: "Yathish", toAsBooking: 100000.0, others: null, mrDKantha: 250000.0, total: 250000.0, dKantha: null, bsp: 0.0, reference: "Existing Client"},
  { slNo: 152, dob: "15.11.2026", clientName: "A G Mahendravarman", siteNo: "250", price: 4000.0, sqft: 1200.0, facing: "West", realtors: "Akshay & Sanjay", toAsBooking: 100000.0, others: null, mrDKantha: null, total: 0.0, dKantha: null, bsp: 0.0, reference: "Website"},
  { slNo: 153, dob: "25.10.2026", clientName: "Shruthi G\n(Kumar - JV Developer)", siteNo: "251", price: 3300.0, sqft: 1200.0, facing: "West", realtors: "BSP", toAsBooking: null, others: null, mrDKantha: 500000.0, total: 500000.0, dKantha: 0.0, bsp: 0.0, reference: "BSP"},
  { slNo: 154, dob: "23.09.2026", clientName: "Manjula K N \n(Kumar - JV Developer)", siteNo: "252", price: 3300.0, sqft: 1200.0, facing: "West", realtors: "BSP", toAsBooking: null, others: null, mrDKantha: 500000.0, total: 500000.0, dKantha: 0.0, bsp: 0.0, reference: "BSP"},
  { slNo: 155, dob: "22.09.2026", clientName: "Pooja K G\n(Kumar - JV Developer)", siteNo: "253", price: 3300.0, sqft: 1200.0, facing: "West", realtors: "BSP", toAsBooking: null, others: null, mrDKantha: 500000.0, total: 500000.0, dKantha: 0.0, bsp: 0.0, reference: "BSP"},
  { slNo: 156, dob: "18.09.2026", clientName: "Varalakshmi C", siteNo: "256", price: 3800.0, sqft: 1200.0, facing: "East", realtors: "Arjun & Dhatri", toAsBooking: null, others: 2760000.0, mrDKantha: 1440000.0, total: 4200000.0, dKantha: 250000.0, bsp: 0.0, reference: "BSP"},
  { slNo: 157, dob: "18.09.2026", clientName: "Preethi H V", siteNo: "257", price: 3800.0, sqft: 1200.0, facing: "East", realtors: "Arjun & Dhatri", toAsBooking: null, others: null, mrDKantha: 500000.0, total: 500000.0, dKantha: 0.0, bsp: 0.0, reference: "BSP"},
  { slNo: 158, dob: "12.09.2026", clientName: "Santhosha", siteNo: "269", price: 4100.0, sqft: 1208.0, facing: "South West", realtors: "Naveen U K", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing client (Kiran roy sir)"},
  { slNo: 159, dob: "06.09.2026", clientName: "Divya Shree", siteNo: "270", price: 3600.0, sqft: 1200.0, facing: "West", realtors: "Abhishek", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Hoarding"},
  { slNo: 160, dob: "06.09.2026", clientName: "Chandra H J", siteNo: "271", price: 3700.0, sqft: 1200.0, facing: "West", realtors: "Abhishek", toAsBooking: 100000.0, others: 500000.0, mrDKantha: 500000.0, total: 1000000.0, dKantha: 0.0, bsp: 500000.0, reference: "Hoarding"},
  { slNo: 161, dob: "23.09.2026", clientName: "Mayur Bohra", siteNo: "272", price: 3550.0, sqft: 1200.0, facing: "West", realtors: "BSP", toAsBooking: 100000.0, others: null, mrDKantha: 250000.0, total: 250000.0, dKantha: 250000.0, bsp: -250000.0, reference: "BSP"},
  { slNo: 162, dob: "23.09.2026", clientName: "Sanjay Kumar Jain", siteNo: "273", price: 3550.0, sqft: 1200.0, facing: "West", realtors: "BSP", toAsBooking: 100000.0, others: null, mrDKantha: 250000.0, total: 250000.0, dKantha: 250000.0, bsp: -250000.0, reference: "BSP"},
  { slNo: 163, dob: "18.10.2026", clientName: "Ramapriyan & Roopashree", siteNo: "274", price: 3575.0, sqft: 1200.0, facing: "West", realtors: "Prakash", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Personal Data"},
  { slNo: 164, dob: "29.09.2026", clientName: "Madappa D S", siteNo: "275", price: 3600.0, sqft: 1200.0, facing: "West", realtors: "Prakash", toAsBooking: 100000.0, others: 750000.0, mrDKantha: 150000.0, total: 900000.0, dKantha: 350000.0, bsp: 400000.0, reference: "Personal Data"},
  { slNo: 165, dob: "15.06.2026", clientName: "M V Vedavyas", siteNo: "276", price: 3600.0, sqft: 1200.0, facing: "West", realtors: "Hemanth & Aravind", toAsBooking: 50000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Walk-in"},
  { slNo: 166, dob: "19.10.2026", clientName: "Nanjundaswamy M S &\nPremchand C Rathore", siteNo: "277", price: 3500.0, sqft: 1200.0, facing: "West", realtors: "Akshay", toAsBooking: 100000.0, others: 400000.0, mrDKantha: 500000.0, total: 900000.0, dKantha: 0.0, bsp: 400000.0, reference: "Kiran Roy Sir"},
  { slNo: 167, dob: "18.10.2026", clientName: "Gowtham M C", siteNo: "278", price: 3600.0, sqft: 1200.0, facing: "West", realtors: "Akshay", toAsBooking: 100000.0, others: 250000.0, mrDKantha: 250000.0, total: 500000.0, dKantha: 250000.0, bsp: 0.0, reference: "Existing Client"},
  { slNo: 168, dob: "12.10.2026", clientName: "Bhuvana B C", siteNo: "279", price: 3600.0, sqft: 1200.0, facing: "West", realtors: "Prakash", toAsBooking: 100000.0, others: 750000.0, mrDKantha: 150000.0, total: 900000.0, dKantha: 350000.0, bsp: 400000.0, reference: "Personal Data"},
  { slNo: 169, dob: "18.10.2026", clientName: "Mohan K", siteNo: "280", price: 3600.0, sqft: 1200.0, facing: "West", realtors: "Chethan", toAsBooking: 100000.0, others: null, mrDKantha: 400000.0, total: 400000.0, dKantha: 100000.0, bsp: -100000.0, reference: "Hoarding"},
  { slNo: 170, dob: "18.10.2026", clientName: "Sumithra (Mohan K)", siteNo: "281", price: 3700.0, sqft: 1200.0, facing: "West", realtors: "Chethan", toAsBooking: 100000.0, others: null, mrDKantha: 400000.0, total: 400000.0, dKantha: 100000.0, bsp: -100000.0, reference: "Hoarding"},
];
