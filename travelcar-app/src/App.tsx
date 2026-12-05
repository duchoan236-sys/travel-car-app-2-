import React, { useState, useMemo, useEffect } from 'react';
import { Map, type Map as MapLibreMap } from 'maplibre-gl';
import { OSM_RASTER_STYLE, createMapMarker, fitMapBounds } from './mapLibre';
import { isFirebaseTrackingConfigured } from './trackingConfig';
import type { LivePosition, TripPositions } from './firebaseTracking';
import OpenStreetMapLocationPicker, { type SelectedMapLocation } from './OpenStreetMapLocationPicker';
import { parseOsrmRoute } from './osrm';
import { parseSharedCoordinates } from './coordinateParser';
import { searchOpenStreetMapAddress, type LocationSearchResult } from './locationSearch';
import { calculateAddonInsertionPlan, type AddonRouteBase } from './routePlanning';

const OpenStreetMapLiveMap = React.lazy(() => import('./OpenStreetMapLiveMap'));
import {
  MapPin,
  Calendar,
  Car,
  ShieldCheck,
  Navigation,
  AlertTriangle,
  Plus,
  CheckCircle2,
  X,
  Phone,
  FileText,
  CloudRain,
  ChevronDown,
  ChevronUp,
  Search,
  LocateFixed,
  Camera,
  ArrowUpDown,
  Wallet,
  Award,
  Truck,
  Filter,
  LogOut,
  UserCircle,
  Lock,
  Clock,
  Copy,
  ChevronLeft,
  Printer,
  Download,
  Scale,
  Radio,
  Play,
  Pause,
  Compass,
  Star,
  ThumbsUp,
  MessageSquareQuote,
  Home,
  Bell,
  User,
  Receipt,
  HelpCircle,
  Settings,
  ChevronRight,
  Mail,
  KeyRound,
  CreditCard,
  ArrowLeftRight,
  Shield,
  Smartphone,
  Building2,
  CornerUpLeft,
  CornerUpRight,
  ArrowUp,
  Volume2,
  VolumeX,
} from 'lucide-react';

// Định mức chi phí vận hành chuẩn cho 6 phân khúc xe du lịch (4 - 45 chỗ)
const VEHICLE_SPECS = {
  4: {
    name: '4 Chỗ',
    model: 'Vios / Accent',
    fuelPer100: 7,
    fuelPrice: 21500,
    dailyWage: 500000,
    depPerKm: 1500,
    depositRate: 0.2,
    addonKm: 8000,
    addonHr: 60000,
    widthM: 1.75,
  },
  7: {
    name: '7 Chỗ',
    model: 'Innova / Carnival',
    fuelPer100: 9,
    fuelPrice: 21500,
    dailyWage: 550000,
    depPerKm: 2000,
    depositRate: 0.2,
    addonKm: 10000,
    addonHr: 70000,
    widthM: 1.85,
  },
  16: {
    name: '16 Chỗ',
    model: 'Transit / Solati',
    fuelPer100: 12,
    fuelPrice: 19500,
    dailyWage: 700000,
    depPerKm: 3000,
    depositRate: 0.3,
    addonKm: 12000,
    addonHr: 100000,
    widthM: 2.05,
  },
  29: {
    name: '29 Chỗ',
    model: 'Thaco Town',
    fuelPer100: 18,
    fuelPrice: 19500,
    dailyWage: 900000,
    depPerKm: 4500,
    depositRate: 0.4,
    addonKm: 16000,
    addonHr: 140000,
    widthM: 2.35,
  },
  34: {
    name: '34 Chỗ',
    model: 'Thaco / County',
    fuelPer100: 20,
    fuelPrice: 19500,
    dailyWage: 1000000,
    depPerKm: 5000,
    depositRate: 0.4,
    addonKm: 18000,
    addonHr: 160000,
    widthM: 2.4,
  },
  45: {
    name: '45 Chỗ',
    model: 'Hyundai Universe',
    fuelPer100: 26,
    fuelPrice: 19500,
    dailyWage: 1200000,
    depPerKm: 6500,
    depositRate: 0.4,
    addonKm: 22000,
    addonHr: 200000,
    widthM: 2.5,
  },
};

// Gợi ý địa điểm và dữ liệu liên kết chia sẻ vị trí
const PLACE_SUGGESTIONS = [
  {
    id: 'p-1',
    name: 'Sân bay Quốc tế Nội Bài (Nhà ga T1/T2), Hà Nội',
    shortName: 'Sân bay Nội Bài',
    lat: 21.2187,
    lng: 105.8042,
    distanceFromHanoi: 0,
    roadWidthM: 12.0,
    safeParkingNote: 'Đón trực tiếp tại làn xe hợp đồng Nhà ga T1/T2.',
    terrain: 'FLAT',
    weatherZone: 'CLEAR',
  },
  {
    id: 'p-2',
    name: 'Nhà hát Lớn Hà Nội, Hoàn Kiếm, Hà Nội',
    shortName: 'Nhà hát Lớn Hà Nội',
    lat: 21.0245,
    lng: 105.8576,
    distanceFromHanoi: 28,
    roadWidthM: 8.0,
    safeParkingNote: 'Đỗ đón nhanh tại quảng trường Cách Mạng Tháng Tám.',
    terrain: 'FLAT',
    weatherZone: 'CLEAR',
  },
  {
    id: 'p-3',
    name: 'Khu du lịch Bãi Cháy & Cảng tàu Tuần Châu, Hạ Long',
    shortName: 'Bãi Cháy, TP. Hạ Long',
    lat: 20.9517,
    lng: 107.0448,
    distanceFromHanoi: 175,
    roadWidthM: 10.0,
    safeParkingNote: 'Bãi đỗ xe du lịch rộng rãi ngay cổng khu nghỉ dưỡng.',
    terrain: 'FLAT',
    weatherZone: 'RAIN_FOG',
  },
  {
    id: 'p-4',
    name: 'Nhà bác Ba - Xã Giao Thủy, Huyện Giao Thủy, Nam Định (Zalo Pin)',
    shortName: 'Nhà bác Ba (Giao Thủy, Nam Định)',
    lat: 20.2412,
    lng: 106.4519,
    distanceFromHanoi: 145,
    roadWidthM: 2.8,
    safeParkingNote: 'Ngõ làng rộng 2.8m. Xe ≥ 16 chỗ đỗ tại Sân Nhà Văn Hóa Thôn (cách cổng 120m).',
    terrain: 'FLAT',
    weatherZone: 'CLEAR',
  },
  {
    id: 'p-5',
    name: 'Homestay Đồi Thông - Thị trấn Tam Đảo, Vĩnh Phúc (Zalo Pin)',
    shortName: 'Homestay Đồi Thông, Tam Đảo',
    lat: 21.4569,
    lng: 105.6438,
    distanceFromHanoi: 82,
    roadWidthM: 3.1,
    safeParkingNote: 'Đường đèo dốc & dốc vào homestay hẹp 3.1m. Xe 29-45 chỗ đỗ bãi trung tâm cách 250m.',
    terrain: 'MOUNTAIN',
    weatherZone: 'STORM_LANDSLIDE',
  },
  {
    id: 'p-6',
    name: 'Khu du lịch Tràng An & Cố đô Hoa Lư, Ninh Bình',
    shortName: 'Tràng An, Ninh Bình',
    lat: 20.2506,
    lng: 105.9745,
    distanceFromHanoi: 105,
    roadWidthM: 9.0,
    safeParkingNote: 'Bãi xe trung tâm KDL Tràng An.',
    terrain: 'FLAT',
    weatherZone: 'CLEAR',
  },
];

// Lịch ngày lễ Tết & Mùa hội hè cao điểm Việt Nam
const HOLIDAY_EVENTS = {
  '2026-11-28': { label: 'Cuối tuần cao điểm', multiplier: 1.1 },
  '2026-11-29': { label: 'Cuối tuần cao điểm', multiplier: 1.1 },
  '2027-01-01': { label: 'Tết Dương Lịch 01/01', multiplier: 1.35 },
  '2027-01-02': { label: 'Nghỉ Tết Dương Lịch', multiplier: 1.35 },
  '2027-02-06': { label: 'Mùng 1 Tết Nguyên Đán', multiplier: 1.45 },
  '2027-02-07': { label: 'Mùng 2 Tết Nguyên Đán', multiplier: 1.45 },
  '2027-02-08': { label: 'Mùng 3 Tết Nguyên Đán', multiplier: 1.45 },
  '2027-04-30': { label: 'Lễ Giải phóng 30/4', multiplier: 1.4 },
  '2027-05-01': { label: 'Quốc tế Lao động 1/5', multiplier: 1.4 },
  '2027-06-15': { label: 'Mùa Hội Hè Cao Điểm', multiplier: 1.2 },
  '2027-06-16': { label: 'Mùa Hội Hè Cao Điểm', multiplier: 1.2 },
  '2027-04-16': { label: 'Giỗ Tổ Hùng Vương (10/3 ÂL)', multiplier: 1.35 },
  '2027-09-01': { label: 'Quốc khánh 2/9', multiplier: 1.4 },
  '2027-09-02': { label: 'Quốc khánh 2/9', multiplier: 1.4 },
};

const MAJOR_HOLIDAY_THRESHOLD = 1.35;
const HOLIDAY_DEPOSIT_BOOST = 0.1;
const DROPOFF_LIMIT = '22:00';

const addMinutesToTime = (timeStr, mins) => {
  const [h, m] = (timeStr || '06:00').split(':').map(Number);
  const total = (((h * 60 + m + mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const TRIP_STATUS_LABEL = {
  OPEN_FOR_BIDS: 'Đang mở đấu thầu',
  CONFIRMED: 'Đã đặt cọc - Chờ khởi hành',
  IN_PROGRESS: 'Đang di chuyển',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy / bảo lưu',
};

const INITIAL_BIDS = [
  {
    id: 'bid-1',
    partnerName: 'Nhà xe Hoàng Long Travel',
    rating: 4.9,
    completedTrips: 312,
    vehicleModel: 'Thaco Town TB85S (Bầu hơi)',
    manufactureYear: 2024,
    licensePlateFull: '29B-889.45',
    verifiedLivePhotoAt: '24/11/2026 • Đã xác thực GPS bãi xe',
    driverName: 'Nguyễn Văn Hùng',
    driverPhone: '0912.345.678',
    driverExpYears: 11,
    driverBadges: ['Đúng giờ 99.8%', 'Lái êm giảm xóc bầu hơi', 'Rành đường quê & đèo'],
    driverReviews: [
      {
        id: 'rv-101',
        customer: 'Chị Thu Hà • Đoàn 26 người đi Tràng An',
        date: '18/11/2026',
        stars: 5,
        comment: 'Bác tài Hùng đến sớm 15 phút, lái cực êm nên người già và trẻ nhỏ trên xe không ai bị say. Xe thơm sạch như mới.',
      },
      {
        id: 'rv-102',
        customer: 'Anh Đức Anh • Công ty TechVina',
        date: '05/11/2026',
        stars: 5,
        comment: 'Rất nhiệt tình hỗ trợ đoàn sắp xếp hành lý, chủ động báo điểm đỗ gần cổng nhà hàng đỡ phải đi bộ xa.',
      },
      {
        id: 'rv-103',
        customer: 'Cô Mai Lan • Gia đình đi lễ đầu tháng',
        date: '22/10/2026',
        stars: 5,
        comment: 'Xe bầu hơi chạy cao tốc không rung lắc, bác tài vui tính, lịch sự và chạy đúng tốc độ quy định.',
      },
    ],
    liveCapturePhoto: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
    exteriorPhotos: [
      'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
      'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    ],
    interiorPhotos: [
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80',
      'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800&q=80',
    ],
    totalPrice: 4850000,
    depositRequired: 1940000,
    note: 'Xe đời mới 2024, ghế ngả êm, tài xế thông thạo đường tỉnh và ngõ nhỏ.',
    status: 'PENDING',
  },
  {
    id: 'bid-2',
    partnerName: 'Vận tải Du lịch Đất Việt',
    rating: 4.8,
    completedTrips: 198,
    vehicleModel: 'Hyundai County Thân Dài (29 chỗ)',
    manufactureYear: 2023,
    licensePlateFull: '30F-668.92',
    verifiedLivePhotoAt: '24/11/2026 • Đã xác thực GPS bãi xe',
    driverName: 'Trần Minh Tuấn',
    driverPhone: '0988.776.554',
    driverExpYears: 9,
    driverBadges: ['Chuẩn bị sẵn nước & khăn lạnh', 'Nhiệt tình hỗ trợ đoàn', 'Không phóng nhanh'],
    driverReviews: [
      {
        id: 'rv-201',
        customer: 'Anh Hoàng Nam • Tour Hạ Long 2N1Đ',
        date: '14/11/2026',
        stars: 5,
        comment: 'Tài xế Tuấn rất đúng giờ, điều hòa mát sâu, có sẵn nước suối và khăn lạnh cho cả đoàn.',
      },
      {
        id: 'rv-202',
        customer: 'Chị Phương Thảo • Nhóm bạn đại học',
        date: '29/10/2026',
        stars: 5,
        comment: 'Giá hợp lý, không phát sinh chi phí mập mờ, bác tài vui vẻ chụp ảnh giúp cả nhóm.',
      },
    ],
    liveCapturePhoto: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    exteriorPhotos: [
      'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    ],
    interiorPhotos: [
      'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800&q=80',
    ],
    totalPrice: 4520000,
    depositRequired: 1808000,
    note: 'Bao trọn phí cao tốc & BOT, miễn phí nước suối và khăn lạnh trên xe.',
    status: 'PENDING',
  },
];

type BidWithReviews = (typeof INITIAL_BIDS)[number] & {
  driverRating?: number;
  partnerReviews?: Array<{
    id: string;
    customer: string;
    date: string;
    stars: number;
    comment: string;
  }>;
};

const INITIAL_PARTNER_FLEET = [
  {
    id: 'veh-4-1',
    seats: 4,
    brandModel: 'Toyota Vios G 2024',
    licensePlate: '30K-412.89',
    manufactureYear: 2024,
    status: 'AVAILABLE',
    driverAssigned: 'Phạm Văn Dũng',
    livePhoto: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800&q=80',
    exteriorPhoto: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800&q=80',
    interiorPhoto: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80',
  },
  {
    id: 'veh-7-1',
    seats: 7,
    brandModel: 'Kia Carnival Signature 2025',
    licensePlate: '30L-885.12',
    manufactureYear: 2025,
    status: 'AVAILABLE',
    driverAssigned: 'Ngô Quốc Bảo',
    livePhoto: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80',
    exteriorPhoto: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80',
    interiorPhoto: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800&q=80',
  },
  {
    id: 'veh-16-1',
    seats: 16,
    brandModel: 'Hyundai Solati H350 (Trần cao)',
    licensePlate: '29B-719.34',
    manufactureYear: 2024,
    status: 'AVAILABLE',
    driverAssigned: 'Đặng Văn Hải',
    livePhoto: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
    exteriorPhoto: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
    interiorPhoto: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80',
  },
  {
    id: 'veh-16-2',
    seats: 16,
    brandModel: 'Ford Transit Limousine 2024',
    licensePlate: '29B-503.77',
    manufactureYear: 2024,
    status: 'ON_TRIP',
    driverAssigned: 'Vũ Đình Phong',
    livePhoto: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    exteriorPhoto: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    interiorPhoto: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800&q=80',
  },
  {
    id: 'veh-29-1',
    seats: 29,
    brandModel: 'Thaco Town TB85S (Bầu hơi)',
    licensePlate: '30K-991.68',
    manufactureYear: 2025,
    status: 'AVAILABLE',
    driverAssigned: 'Lê Hoàng Nam',
    livePhoto: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
    exteriorPhoto: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    interiorPhoto: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80',
  },
  {
    id: 'veh-29-2',
    seats: 29,
    brandModel: 'Hyundai County Thân Dài 2023',
    licensePlate: '29B-334.19',
    manufactureYear: 2023,
    status: 'AVAILABLE',
    driverAssigned: 'Trịnh Văn Sơn',
    livePhoto: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    exteriorPhoto: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
    interiorPhoto: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800&q=80',
  },
  {
    id: 'veh-34-1',
    seats: 34,
    brandModel: 'Thaco Meadow TB87S (34 chỗ)',
    licensePlate: '29F-028.56',
    manufactureYear: 2024,
    status: 'AVAILABLE',
    driverAssigned: 'Hoàng Minh Đức',
    livePhoto: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
    exteriorPhoto: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    interiorPhoto: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80',
  },
  {
    id: 'veh-45-1',
    seats: 45,
    brandModel: 'Hyundai Universe Noble 2025',
    licensePlate: '29B-999.88',
    manufactureYear: 2025,
    status: 'AVAILABLE',
    driverAssigned: 'Nguyễn Thế Anh',
    livePhoto: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    exteriorPhoto: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
    interiorPhoto: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800&q=80',
  },
  {
    id: 'veh-45-2',
    seats: 45,
    brandModel: 'Thaco Bluesky 120S 2024',
    licensePlate: '29B-618.42',
    manufactureYear: 2024,
    status: 'MAINTENANCE',
    driverAssigned: 'Bùi Thanh Tùng',
    livePhoto: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
    exteriorPhoto: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
    interiorPhoto: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80',
  },
];

const NEARBY_ADDON_SUGGESTIONS = [
  { name: 'Hang Múa (Ninh Bình)', detourKm: 14, defaultHours: 1.5 },
  { name: 'Chùa Bái Đính', detourKm: 22, defaultHours: 2.0 },
  { name: 'Homestay Đồi Thông (Zalo Pin)', detourKm: 16, defaultHours: 2.0 },
  { name: 'Nhà người thân tại TP. Phủ Lý (Zalo Pin)', detourKm: 18, defaultHours: 1.0 },
];

const formatVND = (val) => `${Math.round(val).toLocaleString('vi-VN')}đ`;

const maskLicensePlate = (plate) => {
  if (!plate) return '';
  return plate.replace(/\d{2}$/, '**');
};

const getDayOfWeekVi = (dateStr) => {
  const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const d = new Date(`${dateStr}T00:00:00`);
  return Number.isNaN(d.getTime()) ? '' : days[d.getDay()];
};

const addDaysToDateStr = (dateStr, daysToAdd) => {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + daysToAdd);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatDateVi = (dateStr) => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
};

// ===== GARA: GIẤY TỜ XE, HẠNG BẰNG LÁI, KHÓA ĐẤU THẦU =====
const DOC_LABELS = { inspectionExpiry: 'Đăng kiểm', insuranceExpiry: 'Bảo hiểm', permitExpiry: 'Phù hiệu' };
const DOC_SOON_DAYS = 30; // còn <= 30 ngày thì cảnh báo vàng

const daysUntil = (dateStr) => {
  if (!dateStr) return -99999;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(`${dateStr}T00:00:00`).getTime() - startOfToday.getTime()) / 86400000);
};

const getVehicleDocIssues = (v) => {
  if (!v.docs) return { missing: true, expired: [], soon: [] };
  const expired = [];
  const soon = [];
  Object.keys(DOC_LABELS).forEach((k) => {
    const d = daysUntil(v.docs[k]);
    if (d < 0) expired.push(DOC_LABELS[k]);
    else if (d <= DOC_SOON_DAYS) soon.push(DOC_LABELS[k]);
  });
  return { missing: false, expired, soon };
};

// Lý do xe KHÔNG được đấu thầu ('' = đấu thầu được)
const getLockReason = (v) => {
  if (v.status === 'ON_TRIP') return 'Đang chạy tour khác';
  if (v.status === 'MAINTENANCE') return 'Đang bảo dưỡng';
  const issues = getVehicleDocIssues(v);
  if (issues.missing) return 'Chưa khai báo giấy tờ xe';
  if (issues.expired.length > 0) return `Hết hạn ${issues.expired.join(', ')}`;
  return '';
};
const isBiddable = (v) => getLockReason(v) === '';

// Hạng bằng lái theo số chỗ (tham khảo Luật TTATGT đường bộ 2024 — cần đối chiếu quy định hiện hành)
const LICENSE_CLASSES = ['B', 'D1', 'D2', 'D'];
const requiredLicenseClass = (seats) => (seats <= 8 ? 'B' : seats <= 16 ? 'D1' : seats <= 29 ? 'D2' : 'D');
const licenseCovers = (driverClass, seats) =>
  LICENSE_CLASSES.indexOf(driverClass) >= LICENSE_CLASSES.indexOf(requiredLicenseClass(seats));

// Hồ sơ giấy tờ mẫu (demo) theo từng đầu xe
const FLEET_DOCS_DEFAULT = { inspectionExpiry: '2027-06-30', insuranceExpiry: '2027-03-15', permitExpiry: '2027-05-20' };
const FLEET_DOCS_BY_ID = {
  'veh-29-2': { inspectionExpiry: '2026-11-10', insuranceExpiry: '2027-03-15', permitExpiry: '2027-05-20' },
  'veh-34-1': { inspectionExpiry: '2027-06-30', insuranceExpiry: '2026-12-08', permitExpiry: '2027-05-20' },
};

const PARTNER_DRIVERS_SEED = [
  { id: 'drv-1', name: 'Phạm Văn Dũng', phone: '0912000101', licenseClass: 'B', licenseExpiry: '2029-03-01' },
  { id: 'drv-2', name: 'Ngô Quốc Bảo', phone: '0912000102', licenseClass: 'B', licenseExpiry: '2028-09-15' },
  { id: 'drv-3', name: 'Đặng Văn Hải', phone: '0912000103', licenseClass: 'D1', licenseExpiry: '2027-11-30' },
  { id: 'drv-4', name: 'Vũ Đình Phong', phone: '0912000104', licenseClass: 'D1', licenseExpiry: '2028-02-10' },
  { id: 'drv-5', name: 'Lê Hoàng Nam', phone: '0904889991', licenseClass: 'D2', licenseExpiry: '2029-06-20' },
  { id: 'drv-6', name: 'Trịnh Văn Sơn', phone: '0912000106', licenseClass: 'D2', licenseExpiry: '2026-12-15' },
  { id: 'drv-7', name: 'Hoàng Minh Đức', phone: '0912000107', licenseClass: 'D', licenseExpiry: '2028-08-08' },
  { id: 'drv-8', name: 'Nguyễn Thế Anh', phone: '0912000108', licenseClass: 'D', licenseExpiry: '2029-01-12' },
  { id: 'drv-9', name: 'Bùi Thanh Tùng', phone: '0912000109', licenseClass: 'D', licenseExpiry: '2026-10-30' },
];

const VEHICLE_STATUS_LABEL = { AVAILABLE: 'Sẵn sàng', ON_TRIP: 'Đang chạy tour', MAINTENANCE: 'Bảo dưỡng' };

// Số dư ví ký quỹ của nhà xe (demo) — bước Thu nhập & Ví sẽ thay bằng dữ liệu thật
const PARTNER_ESCROW = 15000000;

// Lịch sử chuyến đã chạy của nhà xe (demo)
const PARTNER_TRIP_HISTORY = [
  { code: 'TC-739104', route: 'Nhà hát Lớn Hà Nội → Tràng An, Ninh Bình', date: '12/11/2026 • Khứ hồi 1 ngày', vehicle: 'Thaco Town 29 chỗ • BS 30K-991.68', value: 4600000, stars: 5 },
  { code: 'TC-692418', route: 'Sân bay Nội Bài → Bãi Cháy, Hạ Long', date: '25/10/2026 • Khứ hồi 2 ngày', vehicle: 'Hyundai Solati 16 chỗ • BS 29B-719.34', value: 5200000, stars: 5 },
  { code: 'TC-655230', route: 'Bến xe Mỹ Đình → Chùa Hương, Mỹ Đức', date: '09/10/2026 • Khứ hồi 1 ngày', vehicle: 'Hyundai Universe 45 chỗ • BS 29B-999.88', value: 6900000, stars: 4 },
];

const ADMIN_ACCOUNT = {
  bankId: 'MB',
  bankName: 'MB Bank (Ngân hàng Quân Đội)',
  accountNo: '0123456789',
  accountName: 'CONG TY TRAVEL CAR',
};
const ADMIN_ACCOUNT_IS_DEMO = true;
const DEPOSIT_HOLD_MIN = 15;

const CANCEL_POLICY = [
  { minHours: 48, refundPct: 100, label: 'Hủy trước giờ đón 48 giờ trở lên' },
  { minHours: 24, refundPct: 70, label: 'Hủy trước giờ đón từ 24 đến dưới 48 giờ' },
  { minHours: 0, refundPct: 30, label: 'Hủy trong vòng 24 giờ trước giờ đón' },
];

const CUSTOMER_CANCEL_REASONS = [
  { id: 'PLAN', label: 'Thay đổi kế hoạch / hoãn chuyến' },
  { id: 'OTHER_VEHICLE', label: 'Đã tìm được phương tiện khác' },
  { id: 'PRICE', label: 'Giá chuyến chưa phù hợp' },
  { id: 'WRONG_INFO', label: 'Nhập sai thông tin chuyến (ngày, điểm đón...)' },
  { id: 'PARTNER_ASK', label: 'Nhà xe / tài xế yêu cầu đổi hoặc hủy', fullRefund: true },
  { id: 'WEATHER', label: 'Thời tiết xấu / thiên tai', fullRefund: true },
  { id: 'OTHER', label: 'Lý do khác (ghi rõ bên dưới)' },
];

const PARTNER_CANCEL_REASONS = [
  { id: 'BREAKDOWN', label: 'Xe gặp sự cố / hỏng đột xuất' },
  { id: 'DRIVER_SICK', label: 'Tài xế ốm / không thể đi' },
  { id: 'CONFLICT', label: 'Trùng lịch chuyến khác' },
  { id: 'NO_CONTACT', label: 'Không liên lạc được với khách' },
  { id: 'ROAD', label: 'Điểm đón / đường đi không phù hợp với xe' },
  { id: 'OTHER', label: 'Lý do khác (ghi rõ bên dưới)' },
];

const DRIVER_GPS = { label: 'Bãi xe Cầu Giấy', lat: 21.0369, lng: 105.7937 };

const MOCK_OPEN_JOBS = [
  { id: 'job-m1', seats: 16, pickupName: 'Bến xe Mỹ Đình', lat: 21.0285, lng: 105.7783, destName: 'Sầm Sơn, Thanh Hóa', startDate: '2026-11-27', time: '05:30', days: 2, pax: 14, mode: 'Khứ hồi', floor: 5800000, ceiling: 8400000, isReal: false },
  { id: 'job-m2', seats: 45, pickupName: 'KCN Yên Phong, Bắc Ninh', lat: 21.2105, lng: 105.944, destName: 'Tràng An, Ninh Bình', startDate: '2026-11-28', time: '06:00', days: 1, pax: 40, mode: 'Khứ hồi', floor: 7200000, ceiling: 10400000, isReal: false },
  { id: 'job-m3', seats: 7, pickupName: 'Khách sạn Metropole, Hoàn Kiếm', lat: 21.0253, lng: 105.8564, destName: 'Sân bay Nội Bài', startDate: '2026-11-27', time: '04:30', days: 1, pax: 5, mode: 'Một chiều', floor: 450000, ceiling: 650000, isReal: false },
  { id: 'job-m4', seats: 29, pickupName: 'Làng lụa Vạn Phúc, Hà Đông', lat: 20.9724, lng: 105.7773, destName: 'Chùa Hương, Mỹ Đức', startDate: '2026-11-29', time: '07:00', days: 1, pax: 26, mode: 'Khứ hồi', floor: 4100000, ceiling: 5900000, isReal: false },
  { id: 'job-m5', seats: 4, pickupName: 'Ga Hà Nội, Lê Duẩn', lat: 21.0245, lng: 105.8412, destName: 'Bãi Cháy, Hạ Long', startDate: '2026-11-27', time: '08:00', days: 2, pax: 3, mode: 'Khứ hồi', floor: 2600000, ceiling: 3800000, isReal: false },
];

const haversineKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

const getBrand = (model = '') => {
  const m = model.toLowerCase();
  if (m.includes('thaco')) return { letter: 'T', color: '#0057b8', name: 'Thaco' };
  if (m.includes('hyundai')) return { letter: 'H', color: '#002c5f', name: 'Hyundai' };
  if (m.includes('ford')) return { letter: 'F', color: '#003478', name: 'Ford' };
  if (m.includes('toyota')) return { letter: 'T', color: '#eb0a1e', name: 'Toyota' };
  if (m.includes('kia')) return { letter: 'K', color: '#05141f', name: 'Kia' };
  if (m.includes('vinfast')) return { letter: 'V', color: '#1d4ed8', name: 'VinFast' };
  return { letter: 'X', color: '#475569', name: 'Xe' };
};

function BrandBadge({ model, size = 22 }) {
  const b = getBrand(model);
  return (
    <span
      title={b.name}
      className="inline-flex items-center justify-center rounded-full text-white font-black shrink-0 border-2 border-white shadow"
      style={{ width: size, height: size, background: b.color, fontSize: size * 0.5 }}
    >
      {b.letter}
    </span>
  );
}

function DriverAvatar({ name = '', photo = '', size = 64 }) {
  if (photo) {
    return (
      <img
        src={photo}
        alt={name}
        className="rounded-full object-cover border-2 border-emerald-400 shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  const palette = ['#bae6fd', '#bbf7d0', '#fde68a', '#fbcfe8', '#ddd6fe'];
  const bg = palette[(name.length + name.charCodeAt(0 || 0)) % palette.length] || palette[0];
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className="rounded-full shrink-0 border-2 border-emerald-400">
      <rect width="64" height="64" fill={bg} />
      <path d="M8 64 Q10 46 32 46 Q54 46 56 64Z" fill="#0ea5e9" />
      <rect x="28" y="38" width="8" height="9" rx="3" fill="#f1c9a0" />
      <circle cx="32" cy="28" r="13" fill="#fcd9b6" />
      <path d="M18 27 Q19 12 32 12 Q45 12 46 27 Q41 19 32 19 Q23 19 18 27Z" fill="#1e293b" />
      <circle cx="27" cy="30" r="1.8" fill="#0f172a" />
      <circle cx="37" cy="30" r="1.8" fill="#0f172a" />
      <path d="M27 36 Q32 40 37 36" stroke="#9a3412" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function HappyCarIcon({ size = 160, check = true }) {
  return (
    <svg viewBox="0 0 200 130" width={size} height={size * 0.65} role="img" aria-label="Xe hoạt hình vui mừng">
      <ellipse cx="100" cy="118" rx="72" ry="7" fill="rgba(15,23,42,0.18)" />
      <path
        d="M16 90 Q16 68 38 64 L60 42 Q68 33 82 33 L126 33 Q140 33 148 43 L164 64 Q186 68 186 90 L186 98 Q186 104 180 104 L22 104 Q16 104 16 98 Z"
        fill="#f97316"
        stroke="#9a3412"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M62 62 L72 46 Q76 41 84 41 L126 41 Q134 41 139 48 L150 62 Z" fill="#e0f2fe" stroke="#0c4a6e" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="90" cy="51" r="11" fill="#fff" stroke="#0c4a6e" strokeWidth="2.5" />
      <circle cx="118" cy="51" r="11" fill="#fff" stroke="#0c4a6e" strokeWidth="2.5" />
      <circle cx="92" cy="53" r="5.5" fill="#0f172a" />
      <circle cx="120" cy="53" r="5.5" fill="#0f172a" />
      <circle cx="94" cy="51" r="1.8" fill="#fff" />
      <circle cx="122" cy="51" r="1.8" fill="#fff" />
      <path d="M80 83 Q101 102 122 83 Z" fill="#fff" stroke="#7c2d12" strokeWidth="3" strokeLinejoin="round" />
      <path d="M92 90 L92 95 M101 91 L101 97 M110 90 L110 95" stroke="#fdba74" strokeWidth="2" strokeLinecap="round" />
      <circle cx="30" cy="80" r="7" fill="#fde047" stroke="#9a3412" strokeWidth="2" />
      <circle cx="172" cy="80" r="7" fill="#fde047" stroke="#9a3412" strokeWidth="2" />
      <path d="M26 92 L176 92" stroke="#fed7aa" strokeWidth="3" strokeLinecap="round" />
      <circle cx="52" cy="104" r="17" fill="#1e293b" />
      <circle cx="52" cy="104" r="8" fill="#cbd5e1" />
      <circle cx="152" cy="104" r="17" fill="#1e293b" />
      <circle cx="152" cy="104" r="8" fill="#cbd5e1" />
      {check && (
        <g>
          <circle cx="172" cy="26" r="17" fill="#22c55e" stroke="#fff" strokeWidth="4" />
          <path d="M163 26 L170 33 L182 19" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

// ============================================================================
// THẺ XE & TÀI XẾ ĐÃ ĐẶT CỌC + ĐÁNH GIÁ THỰC TẾ TỪ KHÁCH CŨ
// ============================================================================
function DriverCard({ bid, etaText, onOpenPhotos = undefined, showReviews = false }) {
  const [showAllReviews, setShowAllReviews] = useState(false);
  const reviews = bid.driverReviews || [
    {
      id: 'rv-default-1',
      customer: 'Anh Hoàng Minh • Đoàn khách Hà Nội',
      date: '15/11/2026',
      stars: 5,
      comment: 'Tài xế chạy rất điềm đạm, đúng giờ, xe sạch sẽ thơm tho, hỗ trợ hành lý chu đáo.',
    },
  ];
  const badges = bid.driverBadges || ['Đúng giờ', 'Xe sạch không mùi', 'Lái xe an toàn'];
  const visibleReviews = showAllReviews ? reviews : reviews.slice(0, 2);
  const driverRating =
    typeof bid.driverRating === 'number'
      ? bid.driverRating
      : reviews.reduce((total, review) => total + review.stars, 0) / Math.max(1, reviews.length);

  return (
    <div className="bg-white text-slate-900 border border-emerald-200 rounded-2xl overflow-hidden shadow-xs">
      <div className="bg-emerald-600 text-white px-3.5 py-2 flex items-center justify-between">
        <span className="text-[11px] font-black uppercase tracking-wide">
          Xe & Tài xế phục vụ chuyến của bạn
        </span>
        <span className="text-[10px] font-bold bg-white/20 px-2 py-0.5 rounded-full">
          Đã xác thực GPS & Hồ sơ
        </span>
      </div>

      <div className="p-3.5 flex items-center gap-3">
        <DriverAvatar name={bid.driverName} photo={bid.driverPhoto} size={64} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-base font-black truncate">{bid.driverName}</span>
            <span className="inline-flex items-center gap-0.5 text-xs font-black text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-md border border-amber-200">
              <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> {driverRating.toFixed(1)}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 truncate mt-0.5">
            {bid.partnerName} • {bid.driverExpYears || 8} năm kinh nghiệm ({bid.completedTrips} chuyến)
          </div>
          <div className="flex items-center gap-1.5 mt-1.5">
            <BrandBadge model={bid.vehicleModel} />
            <span className="text-xs font-bold text-slate-800 truncate">{bid.vehicleModel}</span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="font-mono text-base font-black bg-amber-100 border-2 border-amber-400 text-amber-950 px-2.5 py-1 rounded-lg">
            {bid.licensePlateFull}
          </div>
          <div className="text-[10px] font-bold text-slate-500 mt-1">Đời {bid.manufactureYear}</div>
        </div>
      </div>

      {showReviews && (
        <div className="px-3.5 pb-3 space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            {[
              { tab: 'LIVE', label: 'Ảnh chụp live', src: bid.liveCapturePhoto },
              { tab: 'EXTERIOR', label: 'Ngoại thất xe', src: bid.exteriorPhotos?.[0] || bid.liveCapturePhoto },
              { tab: 'INTERIOR', label: 'Khoang ghế ngồi', src: bid.interiorPhotos?.[0] || bid.liveCapturePhoto },
            ].map((img) => (
              <button
                key={img.tab}
                type="button"
                onClick={() => onOpenPhotos && onOpenPhotos(img.tab)}
                className="relative h-20 rounded-xl overflow-hidden border border-slate-200 group"
              >
                <img
                  src={img.src}
                  alt={img.label}
                  className="w-full h-full object-cover group-hover:scale-105 transition"
                />
                <span className="absolute bottom-1 left-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded truncate">
                  {img.label}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {badges.map((badge) => (
              <span
                key={badge}
                className="inline-flex items-center gap-1 text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200 px-2.5 py-1 rounded-full"
              >
                <ThumbsUp className="w-3 h-3 text-sky-600" />
                {badge}
              </span>
            ))}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                <MessageSquareQuote className="w-4 h-4 text-emerald-600" />
                <span>Khách đi trước nhận xét về tài xế {bid.driverName} ({reviews.length})</span>
              </div>
              {reviews.length > 2 && (
                <button
                  type="button"
                  onClick={() => setShowAllReviews((prev) => !prev)}
                  className="text-[11px] font-bold text-sky-700 hover:underline"
                >
                  {showAllReviews ? 'Thu gọn' : `Xem tất cả (${reviews.length})`}
                </button>
              )}
            </div>

            <div className="space-y-2">
              {visibleReviews.map((rv) => (
                <div key={rv.id} className="bg-white border border-slate-200/80 rounded-lg p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-slate-800 truncate">{rv.customer}</span>
                    <span className="text-amber-500 font-black shrink-0">
                      {'★'.repeat(rv.stars)} <span className="text-slate-400 font-normal">• {rv.date}</span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">"{rv.comment}"</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {etaText && (
        <div className="px-3.5 pb-2.5 text-xs text-slate-600 font-medium">
          <Clock className="w-3.5 h-3.5 inline mr-1 text-emerald-600" />
          {etaText}
        </div>
      )}

      <a
        href={`tel:${String(bid.driverPhone).replace(/[^\d+]/g, '')}`}
        className="flex items-center justify-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 border-t border-emerald-200 py-3 text-xs font-black text-emerald-800"
      >
        <Phone className="w-4 h-4" /> Gọi trực tiếp tài xế {bid.driverPhone}
      </a>
    </div>
  );
}

function TripCompletionReview({ bid, tripForm, review, onRate, onCommentChange, onSubmit, onLater }) {
  const renderRating = (field, title, description) => (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
      <div className="text-sm font-black text-slate-900">{title}</div>
      <div className="mt-0.5 text-[11px] text-slate-500">{description}</div>
      <div className="mt-2 flex gap-1" role="group" aria-label={`Đánh giá ${title}`}>
        {[1, 2, 3, 4, 5].map((stars) => (
          <button
            key={stars}
            type="button"
            onClick={() => onRate(field, stars)}
            aria-label={`${title} ${stars} sao`}
            aria-pressed={review[field] === stars}
            className="rounded-lg p-1 transition hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500"
          >
            <Star
              className={`h-8 w-8 ${
                review[field] >= stars ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
              }`}
            />
          </button>
        ))}
        <span className="ml-1 self-center text-sm font-black text-slate-700">
          {review[field] ? `${review[field]}/5` : 'Chọn sao'}
        </span>
      </div>
    </div>
  );

  return (
    <section className="mx-auto w-full max-w-2xl space-y-4 pb-8" aria-live="polite">
      <div className="relative overflow-hidden rounded-[28px] bg-slate-950 p-5 text-white shadow-xl">
        <div aria-hidden="true" className="absolute -right-12 -top-20 h-56 w-56 rounded-full bg-cyan-400/20 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-24 -left-10 h-48 w-48 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/30 bg-emerald-400/15 text-emerald-300">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-200">Hành trình đã khép lại</div>
            <h2 className="mt-1 text-xl font-black leading-tight">Chuyến đi đã hoàn thành</h2>
          </div>
        </div>
        <p className="relative mt-3 max-w-lg text-sm leading-relaxed text-slate-200">
          Cảm ơn bạn rất nhiều vì đã đồng hành cùng TRAVEL CAR. Hy vọng chuyến đi vừa rồi thật thoải mái và an toàn.
        </p>
        <div className="relative mt-4 flex flex-wrap items-center gap-2 text-[11px] font-bold text-white/85">
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5">{tripForm.tripCode}</span>
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5">
            {tripForm.destination.shortName}
          </span>
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5">{bid?.partnerName}</span>
        </div>
      </div>

      {review.submitted ? (
        <div className="rounded-2xl border border-emerald-200 bg-white p-5 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h3 className="mt-3 text-lg font-black text-slate-900">Cảm ơn bạn đã gửi đánh giá!</h3>
          <p className="mt-1 text-sm text-slate-600">
            Chia sẻ của bạn giúp khách khác tìm được nhà xe và tài xế phục vụ chu đáo trong khu vực.
          </p>
          <button
            type="button"
            onClick={onLater}
            className="mt-4 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-black text-white"
          >
            Xem hoạt động
          </button>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div>
            <h3 className="text-base font-black text-slate-900">Bạn đánh giá chuyến đi thế nào?</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Đánh giá nhà xe và tài xế riêng biệt. Điểm tốt cùng nhận xét thực tế giúp tăng khả năng được gợi ý trong khu vực.
            </p>
          </div>
          {renderRating('partnerStars', 'Nhà xe', bid?.partnerName || 'Đơn vị vận tải')}
          {renderRating('driverStars', 'Tài xế', bid?.driverName || 'Tài xế chuyến đi')}
          <label className="block space-y-1.5">
            <span className="text-sm font-black text-slate-900">Chia sẻ nhận xét của bạn (không bắt buộc)</span>
            <textarea
              value={review.comment}
              onChange={(event) => onCommentChange(event.target.value)}
              rows={4}
              maxLength={600}
              placeholder="Ví dụ: nhà xe đúng giờ, tài xế nhiệt tình và hỗ trợ hành lý chu đáo..."
              className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400"
            />
            <span className="block text-right text-[10px] text-slate-400">{review.comment.length}/600</span>
          </label>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              onClick={onLater}
              className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-600"
            >
              Để đánh giá sau
            </button>
            <button
              type="button"
              onClick={onSubmit}
              disabled={!review.partnerStars || !review.driverStars}
              className="flex-1 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-3 text-sm font-black text-white shadow-lg shadow-cyan-900/15 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Gửi đánh giá & hoàn tất
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

// ============================================================================
// CHIA SẺ VỊ TRÍ GPS TRỰC TIẾP
// ============================================================================
function InternalLiveGpsMap({
  isUnlocked,
  minutesToPickup,
  onUnlockPreview,
  driverGps,
  pickupPoints,
  addonStops = [],
  destination,
  selectedBid,
  tripStatus,
  tripArrivedAtDestination = false,
  isSimulating,
  onToggleSimulate,
  onRequestDeviceGps,
  isPartnerView,
  trackingToken,
  onAdvanceStage = null,
}) {
  const [roadRouteCoords, setRoadRouteCoords] = useState([]);
  const [navSteps, setNavSteps] = useState([]);
  const [roadDistanceKm, setRoadDistanceKm] = useState(null);
  const [nextTargetDistanceKm, setNextTargetDistanceKm] = useState(null);
  const [voiceNavEnabled, setVoiceNavEnabled] = useState(false);
  const [navStartedFromGarage, setNavStartedFromGarage] = useState(true);
  const [livePositions, setLivePositions] = useState<TripPositions>({});
  const [gpsSharing, setGpsSharing] = useState(false);
  const [trackingStatus, setTrackingStatus] = useState('');
  const gpsWatchIdRef = React.useRef(null);
  const gpsStartPendingRef = React.useRef(false);
  const gpsMountedRef = React.useRef(true);
  const lastPublishedAtRef = React.useRef(0);
  const [trackingNow, setTrackingNow] = useState(Date.now());

  const waypoints = useMemo(() => {
    return [
      {
        id: 'wp-garage',
        type: 'GARAGE',
        label: 'Xuất phát bãi xe',
        sub: driverGps.label,
        lat: DRIVER_GPS.lat,
        lng: DRIVER_GPS.lng,
      },
      ...pickupPoints.map((pk, idx) => ({
        id: pk.id,
        type: 'PICKUP',
        label: `Điểm đón #${idx + 1} (${pk.eta})`,
        sub: pk.name.split(',')[0],
        lat: pk.lat,
        lng: pk.lng,
        pickedUp: pk.pickedUp,
      })),
      ...addonStops.map((stop) => ({
        id: stop.id,
        type: 'ADDON',
        label: 'Điểm phát sinh',
        sub: stop.name,
        lat: stop.lat,
        lng: stop.lng,
      })),
      {
        id: 'wp-dest',
        type: 'DEST',
        label: 'Điểm trả / Đích đến',
        sub: destination.shortName,
        lat: destination.lat,
        lng: destination.lng,
      },
    ];
  }, [driverGps.label, pickupPoints, addonStops, destination]);

  useEffect(() => {
    if (!isUnlocked || !trackingToken) return undefined;
    if (!/^[a-f0-9]{64}$/.test(trackingToken)) {
      setTrackingStatus('Mã chia sẻ vị trí không hợp lệ.');
      return undefined;
    }
    if (!isFirebaseTrackingConfigured()) {
      setTrackingStatus('Firebase chưa cấu hình. Hãy hoàn tất .env.local để bật đồng bộ GPS.');
      return undefined;
    }
    setTrackingStatus('Đang kết nối dịch vụ vị trí...');
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    import('./firebaseTracking')
      .then(({ subscribeToTripPositions }) => {
        if (cancelled) return;
        unsubscribe = subscribeToTripPositions(
          trackingToken,
          (positions) => {
            setLivePositions(positions);
            setTrackingStatus('Đã kết nối đồng bộ vị trí.');
          },
          (error) => setTrackingStatus(error.message)
        );
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setTrackingStatus(error instanceof Error ? error.message : 'Không thể khởi tạo Firebase.');
        }
      });
    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [isUnlocked, trackingToken]);

  useEffect(() => {
    gpsMountedRef.current = true;
    return () => {
      gpsMountedRef.current = false;
      gpsStartPendingRef.current = false;
      if (gpsWatchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setTrackingNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const stopGpsSharing = async () => {
    if (gpsWatchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchIdRef.current);
      gpsWatchIdRef.current = null;
    }
    setGpsSharing(false);
    try {
      const { stopPublishingTripPosition } = await import('./firebaseTracking');
      await stopPublishingTripPosition(trackingToken, isPartnerView ? 'driver' : 'customer');
      setTrackingStatus('Đã dừng chia sẻ GPS.');
    } catch (error) {
      setTrackingStatus(error instanceof Error ? error.message : 'Không thể dừng chia sẻ GPS.');
    }
  };

  const startGpsSharing = async () => {
    if (gpsWatchIdRef.current !== null || gpsStartPendingRef.current) return;
    if (!/^[a-f0-9]{64}$/.test(trackingToken)) {
      setTrackingStatus('Mã chia sẻ vị trí không hợp lệ.');
      return;
    }
    if (!navigator.geolocation) {
      setTrackingStatus('Thiết bị hoặc trình duyệt này không hỗ trợ GPS.');
      return;
    }
    if (!isFirebaseTrackingConfigured()) {
      setTrackingStatus('Thiếu cấu hình Firebase. Hãy hoàn tất .env.local và bật Anonymous Auth.');
      return;
    }
    gpsStartPendingRef.current = true;
    try {
      const { removeTripPositionOnDisconnect } = await import('./firebaseTracking');
      await removeTripPositionOnDisconnect(trackingToken, isPartnerView ? 'driver' : 'customer');
    } catch (error) {
      if (gpsMountedRef.current) {
        setTrackingStatus(error instanceof Error ? error.message : 'Không thể kết nối dịch vụ GPS.');
      }
      gpsStartPendingRef.current = false;
      return;
    }
    gpsStartPendingRef.current = false;
    if (!gpsMountedRef.current) return;
    setTrackingStatus('Đang chờ quyền truy cập vị trí của thiết bị...');
    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const currentPosition = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyMeters: position.coords.accuracy,
          speedKmh: position.coords.speed === null ? null : Math.max(0, position.coords.speed * 3.6),
          updatedAt: Date.now(),
        };
        if (isPartnerView && onRequestDeviceGps) onRequestDeviceGps(currentPosition);
        setGpsSharing(true);
        setTrackingStatus(`GPS đang chia sẻ • độ chính xác ±${Math.round(currentPosition.accuracyMeters)} m`);
        const now = Date.now();
        if (now - lastPublishedAtRef.current < 5000) return;
        lastPublishedAtRef.current = now;
        void import('./firebaseTracking')
          .then(({ publishTripPosition }) =>
            publishTripPosition(trackingToken, isPartnerView ? 'driver' : 'customer', currentPosition)
          )
          .catch((error: unknown) => {
            setTrackingStatus(error instanceof Error ? error.message : 'Không thể gửi vị trí GPS.');
          });
      },
      (error) => {
        const messages = {
          1: 'Bạn chưa cho phép truy cập vị trí. Hãy bật quyền Location cho trình duyệt.',
          2: 'Không thể xác định GPS của thiết bị.',
          3: 'Yêu cầu GPS hết thời gian chờ. Hãy thử lại.',
        };
        setTrackingStatus(messages[error.code] || 'Không thể lấy vị trí GPS.');
        setGpsSharing(false);
        if (gpsWatchIdRef.current !== null) {
          navigator.geolocation.clearWatch(gpsWatchIdRef.current);
          gpsWatchIdRef.current = null;
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
  };

  const copyTrackingLink = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('tracking', trackingToken);
    try {
      await navigator.clipboard.writeText(url.toString());
      setTrackingStatus('Đã sao chép liên kết theo dõi riêng. Chỉ gửi cho người cần xem vị trí.');
    } catch {
      setTrackingStatus('Không thể sao chép liên kết. Hãy kiểm tra quyền clipboard của trình duyệt.');
    }
  };

  const formatTurnInstruction = (step, isActiveTrip = false, targetName = 'điểm đón khách') => {
    const type = step?.maneuver?.type || '';
    const mod = step?.maneuver?.modifier || '';
    const road = step?.name ? ` vào ${step.name}` : '';
    const distM = Math.round(step?.distance || 0);
    const distLabel = distM >= 1000 ? `${(distM / 1000).toFixed(1)} km` : `${distM} m`;

    if (type === 'arrive') {
      return {
        dir: 'ARRIVE',
        title: isActiveTrip ? `Đã tới ${targetName}${road}` : `Tới điểm đón khách${road}`,
        distLabel: 'Đã tới nơi',
      };
    }
    if (type === 'depart') {
      return {
        dir: 'STRAIGHT',
        title: isActiveTrip ? `Tiếp tục đi${road}` : `Xuất phát từ bãi xe${road}`,
        distLabel,
      };
    }
    if (mod.includes('left')) {
      return {
        dir: 'LEFT',
        title: `${mod.includes('sharp') ? 'Rẽ ngoặt trái' : mod.includes('slight') ? 'Chếch sang trái' : 'Rẽ trái'}${road}`,
        distLabel,
      };
    }
    if (mod.includes('right')) {
      return {
        dir: 'RIGHT',
        title: `${mod.includes('sharp') ? 'Rẽ ngoặt phải' : mod.includes('slight') ? 'Chếch sang phải' : 'Rẽ phải'}${road}`,
        distLabel,
      };
    }
    if (type === 'roundabout' || type === 'rotary') {
      return {
        dir: 'RIGHT',
        title: `Vào vòng xuyến${road}`,
        distLabel,
      };
    }
    return {
      dir: 'STRAIGHT',
      title: `Đi thẳng${road}`,
      distLabel,
    };
  };

  const remoteDriverPosition =
    livePositions.driver && trackingNow - livePositions.driver.updatedAt <= 90000 ? livePositions.driver : null;
  const remoteCustomerPosition =
    livePositions.customer && trackingNow - livePositions.customer.updatedAt <= 90000
      ? livePositions.customer
      : null;

  useEffect(() => {
    if (!isUnlocked || waypoints.length < 2) return;
    let cancelled = false;
    const coordStr = waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
    fetch(
      `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=true`
    )
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data && data.routes && data.routes[0]) {
          const route = data.routes[0];
          const latLngs = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
          setRoadRouteCoords(latLngs);
          setRoadDistanceKm(route.distance / 1000);
          setNextTargetDistanceKm(route.legs?.[0]?.distance ? route.legs[0].distance / 1000 : null);

          // Tách riêng chặng dẫn đường từ Bãi xe -> Điểm đón khách (legs[0..pickupPoints.length-1])
          const pickupLegs = (route.legs || []).slice(0, Math.max(1, pickupPoints.length));
          const parsedSteps = [];
          pickupLegs.forEach((leg) => {
            (leg.steps || []).forEach((st) => {
              parsedSteps.push(formatTurnInstruction(st));
            });
          });
          setNavSteps(parsedSteps);
        } else {
          setRoadRouteCoords(waypoints.map((w) => [w.lat, w.lng]));
          setNextTargetDistanceKm(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRoadRouteCoords(waypoints.map((w) => [w.lat, w.lng]));
          setNextTargetDistanceKm(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isUnlocked, waypoints, pickupPoints.length]);

  const activeCarLatLng = useMemo(() => {
    if (remoteDriverPosition) return [remoteDriverPosition.lat, remoteDriverPosition.lng];
    if (!isSimulating || roadRouteCoords.length < 2) {
      return [driverGps.lat, driverGps.lng];
    }
    const maxIdx = roadRouteCoords.length - 1;
    const exactIdx = Math.min(maxIdx, Math.max(0, driverGps.progress * maxIdx));
    const idx0 = Math.floor(exactIdx);
    const idx1 = Math.min(maxIdx, idx0 + 1);
    const t = exactIdx - idx0;
    const p0 = roadRouteCoords[idx0];
    const p1 = roadRouteCoords[idx1];
    return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
  }, [isSimulating, roadRouteCoords, driverGps.lat, driverGps.lng, driverGps.progress, remoteDriverPosition]);

  // Định tuyến lại từ GPS hiện tại qua các điểm đón, điểm phát sinh đã duyệt rồi tới đích.
  useEffect(() => {
    if (!isUnlocked || !destination) return;
    let cancelled = false;
    if (tripStatus !== 'IN_PROGRESS') return undefined;
    const carSnap = `${Number(activeCarLatLng[1]).toFixed(4)},${Number(activeCarLatLng[0]).toFixed(4)}`;
    const pickupSnaps = pickupPoints
      .filter((point) => !point.pickedUp)
      .map((point) => `${Number(point.lng).toFixed(4)},${Number(point.lat).toFixed(4)}`);
    const destSnap = `${Number(destination.lng).toFixed(4)},${Number(destination.lat).toFixed(4)}`;
    const addonSnaps = addonStops
      .filter((stop) => stop.status === 'APPROVED' && stop.navStatus !== 'ARRIVED')
      .map((stop) => `${Number(stop.lng).toFixed(4)},${Number(stop.lat).toFixed(4)}`);
    const nextTargetName =
      pickupPoints.find((point) => !point.pickedUp)?.name ||
      addonStops.find((stop) => stop.status === 'APPROVED' && stop.navStatus !== 'ARRIVED')?.name ||
      destination.shortName;
    const routeCoordinates = [carSnap, ...pickupSnaps, ...addonSnaps, destSnap].join(';');

    fetch(
      `https://router.project-osrm.org/route/v1/driving/${routeCoordinates}?overview=full&geometries=geojson&steps=true`
    )
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data && data.routes && data.routes[0]) {
          const route = data.routes[0];
          if (route.legs && route.legs[0] && route.legs[0].steps) {
            setNavSteps(route.legs[0].steps.map((st) => formatTurnInstruction(st, true, nextTargetName)));
            setRoadDistanceKm(route.distance / 1000);
            setNextTargetDistanceKm(route.legs[0].distance / 1000);
          }
        }
      })
      .catch(() => {
        if (!cancelled && tripStatus === 'IN_PROGRESS') {
          setNavSteps([]);
          setNextTargetDistanceKm(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isUnlocked,
    tripStatus,
    pickupPoints,
    addonStops,
    destination,
    Math.round(activeCarLatLng[0] * 500),
    Math.round(activeCarLatLng[1] * 500),
  ]);

  const nextTargetInfo = useMemo(() => {
    const nextPickup = pickupPoints.find((p) => !p.pickedUp);
    if (nextPickup) {
      const dist =
        nextTargetDistanceKm ??
        haversineKm(activeCarLatLng[0], activeCarLatLng[1], nextPickup.lat, nextPickup.lng);
      const etaMins = Math.max(1, Math.round((dist / Math.max(driverGps.speedKmh || 38, 15)) * 60));
      return {
        stageLabel: 'Đang di chuyển tới điểm đón khách',
        targetName: nextPickup.name.split(',')[0],
        targetLabel: 'điểm đón',
        distanceKm: dist,
        etaMins,
      };
    }
    const nextAddon = addonStops.find((stop) => stop.status === 'APPROVED' && stop.navStatus !== 'ARRIVED');
    if (nextAddon) {
      const dist =
        nextTargetDistanceKm ??
        haversineKm(activeCarLatLng[0], activeCarLatLng[1], nextAddon.lat, nextAddon.lng);
      const etaMins = Math.max(1, Math.round((dist / Math.max(driverGps.speedKmh || 38, 15)) * 60));
      return {
        stageLabel: 'Đang di chuyển tới điểm phát sinh',
        targetName: nextAddon.name,
        targetLabel: 'điểm phát sinh',
        distanceKm: dist,
        etaMins,
      };
    }
    const dist =
      nextTargetDistanceKm ??
      haversineKm(activeCarLatLng[0], activeCarLatLng[1], destination.lat, destination.lng);
    const etaMins = Math.max(1, Math.round((dist / Math.max(driverGps.speedKmh || 45, 20)) * 60));
    return {
      stageLabel: 'Đã đón đủ khách • Đang di chuyển tới điểm đến',
      targetName: destination.shortName,
      targetLabel: 'điểm đến',
      distanceKm: dist,
      etaMins,
    };
  }, [activeCarLatLng, driverGps.speedKmh, pickupPoints, addonStops, destination, nextTargetDistanceKm]);

  const currentTurnStep = useMemo(() => {
    if (navSteps.length === 0) {
      return {
        dir: 'STRAIGHT',
        title: `Di chuyển tới ${nextTargetInfo.targetName}`,
        distLabel: `${nextTargetInfo.distanceKm.toFixed(1)} km`,
      };
    }
    const idx =
      isPartnerView && tripStatus === 'IN_PROGRESS'
        ? 0
        : Math.min(navSteps.length - 1, Math.floor(Math.min(0.99, driverGps.progress * 2.2) * navSteps.length));
    return navSteps[idx];
  }, [navSteps, driverGps.progress, nextTargetInfo, isPartnerView, tripStatus]);

  const mapDriverPosition: LivePosition = remoteDriverPosition || {
    lat: activeCarLatLng[0],
    lng: activeCarLatLng[1],
    accuracyMeters: 0,
    speedKmh: driverGps.speedKmh,
    updatedAt: trackingNow,
  };
  const mapStops = useMemo(
    () =>
      waypoints.map((waypoint) => ({
        id: waypoint.id,
        label: `${waypoint.label}: ${waypoint.sub}`,
        lat: waypoint.lat,
        lng: waypoint.lng,
      })),
    [waypoints]
  );

  useEffect(() => {
    if (!voiceNavEnabled || !isPartnerView || typeof window === 'undefined' || !window.speechSynthesis) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(
        `Sau ${currentTurnStep.distLabel}, ${currentTurnStep.title}`
      );
      utter.lang = 'vi-VN';
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    } catch (e) {
      // ignore speech error on unsupported devices
    }
  }, [voiceNavEnabled, isPartnerView, currentTurnStep]);

  return (
    <div className="bg-slate-950 text-white rounded-2xl border-2 border-sky-500/60 overflow-hidden shadow-md">
      {/* THANH DẪN ĐƯỜNG TỪNG NGÃ RẼ CHO TÀI XẾ KHI XUẤT PHÁT TỪ BÃI ĐI ĐÓN KHÁCH */}
      {isUnlocked && isPartnerView && (
        <div className="bg-gradient-to-r from-sky-700 via-blue-600 to-cyan-700 px-3.5 py-3 border-b border-sky-400/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-slate-950/35 border border-white/30 flex items-center justify-center shrink-0">
              {currentTurnStep.dir === 'LEFT' ? (
                <CornerUpLeft className="w-6 h-6 text-white" />
              ) : currentTurnStep.dir === 'RIGHT' ? (
                <CornerUpRight className="w-6 h-6 text-white" />
              ) : currentTurnStep.dir === 'ARRIVE' ? (
                <MapPin className="w-6 h-6 text-amber-300" />
              ) : (
                <ArrowUp className="w-6 h-6 text-white" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase bg-slate-950/40 px-2 py-0.5 rounded text-sky-100">
                  {tripStatus === 'IN_PROGRESS'
                    ? `Đang đi tới: ${nextTargetInfo.targetName}`
                    : 'Dẫn đường bãi xe → Đón khách'}
                </span>
                <span className="text-xs font-black text-amber-200">{currentTurnStep.distLabel}</span>
              </div>
              <div className="text-sm sm:text-base font-black text-white truncate mt-0.5">
                {currentTurnStep.title}
              </div>
              <div className="text-[11px] text-sky-100 truncate">
                {tripStatus === 'IN_PROGRESS' ? (
                  <>
                    Điểm đi: <strong>{pickupPoints[0]?.name.split(',')[0]}</strong> → Đích:{' '}
                    <strong>{destination.shortName}</strong>
                  </>
                ) : (
                  <>
                    Điểm đón khách: <strong>{pickupPoints[0]?.name}</strong>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setVoiceNavEnabled((v) => !v)}
              title="Bật/Tắt giọng nói dẫn đường tiếng Việt"
              className={`p-2 rounded-xl border ${
                voiceNavEnabled
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-slate-950/30 text-white border-white/25'
              }`}
            >
              {voiceNavEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setNavStartedFromGarage(true);
                if (tripStatus !== 'IN_PROGRESS' && onAdvanceStage) {
                  onAdvanceStage();
                }
                if (!isSimulating) onToggleSimulate();
              }}
              className="px-3 py-2 rounded-xl bg-slate-950 text-sky-300 font-black text-[11px] border border-sky-300/40"
            >
              {tripStatus === 'IN_PROGRESS' ? 'Đang chở khách' : 'Bắt đầu chở khách'}
            </button>
          </div>
        </div>
      )}

      <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                isUnlocked ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                isUnlocked ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
          </span>
          <div>
            <div className="text-xs font-black uppercase tracking-wide text-sky-400 flex items-center gap-1.5">
              <Compass className="w-4 h-4" />
              OpenStreetMap • Theo dõi GPS có chia sẻ
            </div>
            <div className="text-[10px] text-slate-400">
              {isUnlocked
                ? `${remoteDriverPosition ? 'GPS xe trực tiếp' : isSimulating ? 'GPS mô phỏng' : 'Chưa có GPS xe mới'} • Cập nhật lúc ${remoteDriverPosition ? new Date(remoteDriverPosition.updatedAt).toLocaleTimeString('vi-VN') : driverGps.updatedAt}${
                    roadDistanceKm ? ` • Tuyến thực tế ${roadDistanceKm.toFixed(1)} km` : ''
                  }`
                : `Tự động mở định vị xe trước giờ đón 60 phút (Còn ${minutesToPickup} phút)`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isUnlocked && (
            <button
              type="button"
              onClick={onToggleSimulate}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                isSimulating
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-sky-600 hover:bg-sky-500 text-white'
              }`}
            >
              {isSimulating ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {isSimulating ? 'Tạm dừng' : 'Chạy thử GPS'}
            </button>
          )}
          {isUnlocked && (
            <button
              type="button"
              onClick={gpsSharing ? stopGpsSharing : startGpsSharing}
              className={`px-2.5 py-1 rounded-lg text-white text-[11px] font-bold flex items-center gap-1 ${
                gpsSharing ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
            >
              <Radio className="w-3 h-3" /> {gpsSharing ? 'Dừng chia sẻ GPS' : 'Chia sẻ GPS của tôi'}
            </button>
          )}
          {isUnlocked && (
            <button
              type="button"
              onClick={copyTrackingLink}
              disabled={!isFirebaseTrackingConfigured() || !/^[a-f0-9]{64}$/.test(trackingToken)}
              className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Copy className="w-3 h-3" /> Sao chép link
            </button>
          )}
        </div>
      </div>

      {!isUnlocked ? (
        <div className="p-5 text-center space-y-3 bg-gradient-to-b from-slate-900 to-slate-950">
          <div className="inline-flex p-3 rounded-2xl bg-sky-500/15 border border-sky-500/30 text-sky-400">
            <Clock className="w-7 h-7" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h4 className="text-sm font-black text-white">
              Chế độ theo dõi GPS tài xế sẽ mở trước giờ đón 1 tiếng
            </h4>
            <p className="text-xs text-slate-400">
              Bản đồ thực địa tự động kích hoạt trước{' '}
              <strong className="text-sky-300">60 phút</strong> so với giờ đón ({pickupPoints[0]?.eta}).
            </p>
          </div>
          <button
            type="button"
            onClick={onUnlockPreview}
            className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-black rounded-xl shadow"
          >
            Xem thử ngay (Mô phỏng còn 45 phút trước giờ đón)
          </button>
        </div>
      ) : (
        <div className="space-y-0">
          <div className="grid grid-cols-3 divide-x divide-slate-800 bg-slate-900/90 border-b border-slate-800 text-center py-2 px-2">
            <div>
              <div className="text-[10px] text-slate-400">Cách {nextTargetInfo.targetLabel}</div>
              <div className="text-sm font-black text-emerald-400">{nextTargetInfo.distanceKm.toFixed(1)} km</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Dự kiến tới nơi</div>
              <div className="text-sm font-black text-sky-400">~{nextTargetInfo.etaMins} phút</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Vận tốc GPS xe</div>
              <div className="text-sm font-black text-amber-400">
                {remoteDriverPosition?.speedKmh ?? driverGps.speedKmh} km/h
              </div>
            </div>
          </div>

          <div className="relative bg-slate-900">
            <React.Suspense
              fallback={
                <div className="flex min-h-[288px] items-center justify-center bg-slate-900 text-xs font-bold text-sky-300" role="status">
                    Đang tải OpenStreetMap...
                </div>
              }
            >
                <OpenStreetMapLiveMap
                stops={mapStops}
                driverPosition={mapDriverPosition}
                customerPosition={remoteCustomerPosition}
                showCustomerLocator={!isPartnerView}
              />
            </React.Suspense>

            <div className="px-3 py-1.5 bg-slate-950/95 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
              <span>
                Tọa độ GPS xe:{' '}
                <strong className="text-emerald-400 font-mono">
                  {activeCarLatLng[0].toFixed(4)}, {activeCarLatLng[1].toFixed(4)}
                </strong>
              </span>
              <span>
                {nextTargetInfo.stageLabel}: <strong className="text-white">{nextTargetInfo.targetName}</strong>
              </span>
            </div>
            <div className="px-3 py-2 border-t border-slate-800 text-[10px] text-slate-300" role="status" aria-live="polite">
              {trackingStatus || (remoteCustomerPosition ? 'Đã nhận vị trí khách hàng.' : 'Vị trí khách hàng chưa được chia sẻ.')}
              {remoteCustomerPosition && (
                <span className="ml-1 text-slate-400">
                  Cập nhật {new Date(remoteCustomerPosition.updatedAt).toLocaleTimeString('vi-VN')}
                </span>
              )}
            </div>
          </div>

          <div className="p-3 bg-slate-900 border-t border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-300">
                Trạng thái lộ trình:{' '}
                <strong className="text-emerald-400">
                  {tripArrivedAtDestination
                    ? 'Đã tới điểm đến • chờ tài xế hoàn tất'
                    : tripStatus === 'IN_PROGRESS'
                    ? 'Đang trên hành trình'
                    : 'Xe đang di chuyển tới điểm đón'}
                </strong>
              </span>
              {isPartnerView && onAdvanceStage && (
                <button
                  type="button"
                  onClick={onAdvanceStage}
                  className="px-3 py-1 bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-black rounded-lg"
                >
                  {tripStatus === 'IN_PROGRESS'
                    ? tripArrivedAtDestination
                      ? 'Kết thúc hành trình'
                      : 'Xác nhận đã tới điểm đến'
                    : 'Cập nhật chặng tiếp theo →'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {pickupPoints.map((pt, idx) => (
                <div
                  key={pt.id}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] ${
                    pt.pickedUp
                      ? 'bg-emerald-950/50 border-emerald-700 text-emerald-300'
                      : 'bg-slate-800/80 border-slate-700 text-slate-200'
                  }`}
                >
                  <span className="truncate pr-2">
                    <strong>
                      #{idx + 1} ({pt.eta})
                    </strong>{' '}
                    {pt.name.split(',')[0]}
                  </span>
                  <span className="shrink-0 font-black">{pt.pickedUp ? '✓ Đã đón' : 'Chờ đón'}</span>
                </div>
              ))}
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border bg-orange-950/40 border-orange-700/70 text-orange-200 text-[11px]">
                <span className="truncate pr-2">
                  <strong>Đích:</strong> {destination.shortName}
                </span>
                <span className="shrink-0 font-bold">
                  Trả {destination.roadWidthM < 4 ? '(Đỗ điểm hẹn)' : 'tận nơi'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ===================== ĐỐI TÁC ĐỊA ĐIỂM (NHÀ HÀNG • KHÁCH SẠN • VUI CHƠI • RESORT • ĐIỂM DỪNG) =====================
const PLACE_TYPES = {
  RESTAURANT: { label: 'Nhà hàng', emoji: '🍜', from: '#f97316', to: '#ea580c' },
  HOTEL: { label: 'Khách sạn', emoji: '🏨', from: '#3b82f6', to: '#1d4ed8' },
  ENTERTAINMENT: { label: 'Khu vui chơi', emoji: '🎡', from: '#a855f7', to: '#7e22ce' },
  RESORT: { label: 'Resort nghỉ dưỡng', emoji: '🏝️', from: '#14b8a6', to: '#0f766e' },
  REST_STOP: { label: 'Điểm dừng chân', emoji: '⛽', from: '#64748b', to: '#334155' },
};

// Hoa hồng MẪU — chỉnh theo hợp đồng thật với từng đối tác
const PLATFORM_COMMISSION_PCT = 10; // % doanh thu khách chi tại địa điểm, địa điểm trả cho sàn
const DRIVER_SHARE_OF_COMMISSION_PCT = 30; // % hoa hồng của sàn được chia lại cho tài xế
// Điều kiện lên mục "Đề xuất trên hành trình"
const RECOMMEND_MIN_RATING = 4.5;
const RECOMMEND_MIN_VISITS = 100;

const PLACE_SERVICE_OPTIONS = [
  'Bãi đỗ xe lớn (xe 29–45 chỗ)',
  'Nhà vệ sinh sạch sẽ',
  'Wifi miễn phí',
  'Phòng ăn riêng cho đoàn',
  'Set menu đoàn',
  'Ăn nghỉ miễn phí cho tài xế',
  'Thanh toán QR / thẻ',
  'Xuất hóa đơn VAT',
  'Hướng dẫn viên / thuyết minh',
  'Phòng nghỉ qua đêm',
  'Hồ bơi',
  'Khu vui chơi trẻ em',
  'Bán đặc sản mang về',
];

const placePhotos = (type) => {
  const ids = {
    RESTAURANT: ['photo-1517248135467-4c7edcad34c4', 'photo-1414235077428-338989a2e8c0', 'photo-1555396273-367ea4eb4db5'],
    HOTEL: ['photo-1566073771259-6a8506099945', 'photo-1551882547-ff40c63fe5fa', 'photo-1542314831-068cd1dbfeeb'],
    RESORT: ['photo-1540541338287-41700207dee6', 'photo-1520250497591-112f2f40a3f4', 'photo-1582719508461-905c673771fd'],
    ENTERTAINMENT: ['photo-1513889961551-628c1e5e2ee9', 'photo-1533174072545-7a4b6ad7a6c3', 'photo-1464207687429-7505649dae38'],
    REST_STOP: ['photo-1470337458703-46ad1756a187', 'photo-1495474472287-4d71bcdd2085', 'photo-1501339847302-ac426a4a7cbb'],
  };
  return (ids[type] || ids.RESTAURANT).map((id) => `https://images.unsplash.com/${id}?w=800&q=80`);
};

// Dữ liệu MẪU để demo (tên địa điểm là giả định, không phải doanh nghiệp thật)
const SEED_PLACES = [
  { id: 'pl-1', ownerPhone: '0911000001', type: 'RESTAURANT', name: 'Nhà hàng Đặc sản Dê Núi', address: 'Khu du lịch Tràng An, Hoa Lư, Ninh Bình', lat: 20.257, lng: 105.975, nearDestId: 'p-6', detourKm: 6, stopHours: 1.5, openHours: '08:00 – 21:30', avgSpend: 220000, rating: 4.8, reviews: 612, visits: 1280, services: ['Bãi đỗ xe lớn (xe 29–45 chỗ)', 'Phòng ăn riêng cho đoàn', 'Set menu đoàn', 'Ăn nghỉ miễn phí cho tài xế', 'Thanh toán QR / thẻ', 'Xuất hóa đơn VAT'], goods: 'Cơm cháy, rượu Kim Sơn, thịt dê khô', commissionPct: 10, status: 'APPROVED' },
  { id: 'pl-2', ownerPhone: '', type: 'RESORT', name: 'Resort Suối Khoáng Tràng An', address: 'Gia Sinh, Gia Viễn, Ninh Bình', lat: 20.2, lng: 105.93, nearDestId: 'p-6', detourKm: 11, stopHours: 2.5, openHours: '24/7', avgSpend: 650000, rating: 4.7, reviews: 340, visits: 560, services: ['Bãi đỗ xe lớn (xe 29–45 chỗ)', 'Hồ bơi', 'Phòng nghỉ qua đêm', 'Wifi miễn phí', 'Thanh toán QR / thẻ', 'Xuất hóa đơn VAT'], goods: 'Combo tắm khoáng, spa', commissionPct: 12, status: 'APPROVED' },
  { id: 'pl-3', ownerPhone: '', type: 'ENTERTAINMENT', name: 'Khu vui chơi Mây Tam Đảo', address: 'Thị trấn Tam Đảo, Vĩnh Phúc', lat: 21.455, lng: 105.64, nearDestId: 'p-5', detourKm: 4, stopHours: 2, openHours: '08:00 – 18:00', avgSpend: 150000, rating: 4.6, reviews: 280, visits: 410, services: ['Khu vui chơi trẻ em', 'Hướng dẫn viên / thuyết minh', 'Nhà vệ sinh sạch sẽ', 'Thanh toán QR / thẻ'], goods: 'Quà lưu niệm, đặc sản Tam Đảo', commissionPct: 10, status: 'APPROVED' },
  { id: 'pl-4', ownerPhone: '', type: 'HOTEL', name: 'Khách sạn Đồi Thông Tam Đảo', address: 'Tam Đảo, Vĩnh Phúc', lat: 21.458, lng: 105.646, nearDestId: 'p-5', detourKm: 3, stopHours: 1, openHours: '24/7', avgSpend: 800000, rating: 4.5, reviews: 190, visits: 250, services: ['Phòng nghỉ qua đêm', 'Wifi miễn phí', 'Bãi đỗ xe lớn (xe 29–45 chỗ)', 'Ăn nghỉ miễn phí cho tài xế', 'Xuất hóa đơn VAT'], goods: '', commissionPct: 10, status: 'APPROVED' },
  { id: 'pl-5', ownerPhone: '', type: 'RESTAURANT', name: 'Nhà hàng Hải sản Bãi Cháy', address: 'Bãi Cháy, TP. Hạ Long, Quảng Ninh', lat: 20.955, lng: 107.05, nearDestId: 'p-3', detourKm: 5, stopHours: 1.5, openHours: '10:00 – 22:00', avgSpend: 350000, rating: 4.9, reviews: 902, visits: 2100, services: ['Bãi đỗ xe lớn (xe 29–45 chỗ)', 'Phòng ăn riêng cho đoàn', 'Set menu đoàn', 'Ăn nghỉ miễn phí cho tài xế', 'Thanh toán QR / thẻ', 'Xuất hóa đơn VAT', 'Bán đặc sản mang về'], goods: 'Chả mực, khô cá, hải sản đóng gói', commissionPct: 10, status: 'APPROVED' },
  { id: 'pl-6', ownerPhone: '', type: 'RESORT', name: 'Resort Vịnh Xanh Hạ Long', address: 'Hùng Thắng, Hạ Long, Quảng Ninh', lat: 20.94, lng: 107.0, nearDestId: 'p-3', detourKm: 9, stopHours: 3, openHours: '24/7', avgSpend: 1200000, rating: 4.7, reviews: 410, visits: 780, services: ['Hồ bơi', 'Phòng nghỉ qua đêm', 'Bãi đỗ xe lớn (xe 29–45 chỗ)', 'Wifi miễn phí', 'Hướng dẫn viên / thuyết minh', 'Xuất hóa đơn VAT'], goods: 'Tour du thuyền, spa', commissionPct: 12, status: 'APPROVED' },
  { id: 'pl-7', ownerPhone: '', type: 'REST_STOP', name: 'Trạm dừng chân Quốc lộ 10', address: 'QL10, Nam Định', lat: 20.3, lng: 106.3, nearDestId: 'p-4', detourKm: 2, stopHours: 0.5, openHours: '05:00 – 23:00', avgSpend: 90000, rating: 4.4, reviews: 120, visits: 300, services: ['Bãi đỗ xe lớn (xe 29–45 chỗ)', 'Nhà vệ sinh sạch sẽ', 'Ăn nghỉ miễn phí cho tài xế', 'Bán đặc sản mang về'], goods: 'Bánh gai, nem nắm, nước giải khát', commissionPct: 8, status: 'APPROVED' },
  { id: 'pl-8', ownerPhone: '', type: 'RESTAURANT', name: 'Quán cơm Bác Ba – Giao Thủy', address: 'Giao Thủy, Nam Định', lat: 20.245, lng: 106.455, nearDestId: 'p-4', detourKm: 1, stopHours: 1, openHours: '07:00 – 20:00', avgSpend: 120000, rating: 4.6, reviews: 75, visits: 60, services: ['Set menu đoàn', 'Thanh toán QR / thẻ', 'Bán đặc sản mang về'], goods: 'Gạo tám Giao Thủy, nem chua', commissionPct: 8, status: 'APPROVED' },
  { id: 'pl-9', ownerPhone: '', type: 'RESTAURANT', name: 'Nhà hàng Phố Cổ Hà Nội', address: 'Hoàn Kiếm, Hà Nội', lat: 21.03, lng: 105.852, nearDestId: 'p-2', detourKm: 2, stopHours: 1.5, openHours: '10:00 – 22:30', avgSpend: 260000, rating: 4.7, reviews: 530, visits: 1500, services: ['Phòng ăn riêng cho đoàn', 'Set menu đoàn', 'Thanh toán QR / thẻ', 'Xuất hóa đơn VAT'], goods: 'Cà phê, bánh cốm, ô mai', commissionPct: 10, status: 'APPROVED' },
  { id: 'pl-10', ownerPhone: '', type: 'REST_STOP', name: 'Điểm dừng chân Cao tốc Pháp Vân', address: 'Cao tốc Pháp Vân – Ninh Bình', lat: 20.6, lng: 105.9, nearDestId: 'ROUTE', detourKm: 3, stopHours: 0.5, openHours: '24/7', avgSpend: 80000, rating: 4.6, reviews: 400, visits: 900, services: ['Bãi đỗ xe lớn (xe 29–45 chỗ)', 'Nhà vệ sinh sạch sẽ', 'Wifi miễn phí', 'Ăn nghỉ miễn phí cho tài xế', 'Thanh toán QR / thẻ'], goods: 'Đồ ăn nhanh, nước uống, quà địa phương', commissionPct: 8, status: 'APPROVED' },
].map((p) => ({ ...p, photos: placePhotos(p.type), isDemo: true }));

const isRecommendedPlace = (p) =>
  p.status === 'APPROVED' && p.rating >= RECOMMEND_MIN_RATING && p.visits >= RECOMMEND_MIN_VISITS;

const parseMapsLink = (text) => parseSharedCoordinates(text);

const createDestinationFromLocation = ({ name, lat, lng }: { name?: string; lat: number; lng: number }) => {
  const knownPlace = PLACE_SUGGESTIONS.find((place) => haversineKm(place.lat, place.lng, lat, lng) < 0.15);
  if (knownPlace && !name) return knownPlace;

  const displayName = name?.trim() || `Vị trí chia sẻ (${lat.toFixed(6)}, ${lng.toFixed(6)})`;
  return {
    ...(knownPlace || {}),
    id: knownPlace ? knownPlace.id : `coord-${lat}-${lng}`,
    name: displayName,
    shortName: knownPlace && !name ? knownPlace.shortName : displayName.split(',')[0].trim(),
    lat,
    lng,
    distanceFromHanoi:
      knownPlace?.distanceFromHanoi ??
      Math.max(1, Math.round(haversineKm(21.0285, 105.8542, lat, lng) * 1.25)),
    roadWidthM: knownPlace?.roadWidthM || 8,
    safeParkingNote:
      knownPlace?.safeParkingNote ||
      'Đường vào và điểm đỗ tại tọa độ chia sẻ chưa được xác minh. Vui lòng kiểm tra trước chuyến đi.',
    terrain: knownPlace?.terrain || 'FLAT',
    weatherZone: knownPlace?.weatherZone || 'CLEAR',
  };
};

function BackButton({ onClick, label = 'Quay lại' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="shrink-0 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center text-white"
    >
      <ChevronLeft className="w-6 h-6" />
    </button>
  );
}

function PlacePhoto({ src, type, className = '' }) {
  const [failed, setFailed] = useState(false);
  const t = PLACE_TYPES[type] || PLACE_TYPES.RESTAURANT;
  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center text-5xl ${className}`}
        style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }}
      >
        {t.emoji}
      </div>
    );
  }
  return <img src={src} alt="" className={`object-cover ${className}`} onError={() => setFailed(true)} />;
}

// Thư viện ảnh vuốt ngang
function PlaceGallery({ photos, type, heightClass = 'h-44' }) {
  const ref = React.useRef(null);
  const [idx, setIdx] = useState(0);
  const onScroll = () => {
    const el = ref.current;
    if (el && el.clientWidth) setIdx(Math.round(el.scrollLeft / el.clientWidth));
  };
  const go = (d) => {
    const el = ref.current;
    if (!el) return;
    const next = Math.max(0, Math.min(photos.length - 1, idx + d));
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  };
  return (
    <div className="relative">
      <div
        ref={ref}
        onScroll={onScroll}
        className="flex overflow-x-auto"
        style={{ scrollSnapType: 'x mandatory', scrollbarWidth: 'none' }}
      >
        {photos.map((src, i) => (
          <div key={i} className="min-w-full" style={{ scrollSnapAlign: 'center' }}>
            <PlacePhoto src={src} type={type} className={`w-full ${heightClass}`} />
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(-1)}
            className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/45 text-white flex items-center justify-center"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/45 text-white flex items-center justify-center rotate-180"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="absolute bottom-1.5 left-0 right-0 flex justify-center gap-1">
            {photos.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full ${i === idx ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function PlaceCard({ place, added, canCancel, onAdd, onRemove, onOpen }) {
  const t = PLACE_TYPES[place.type] || PLACE_TYPES.RESTAURANT;
  const rec = isRecommendedPlace(place);
  return (
    <div className="w-64 shrink-0 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden" style={{ scrollSnapAlign: 'start' }}>
      <button type="button" onClick={() => onOpen(place)} className="block w-full relative text-left">
        <PlacePhoto src={place.photos[0]} type={place.type} className="w-full h-32" />
        <span className="absolute top-2 left-2 text-[10px] font-black px-2 py-0.5 rounded-full bg-white/95 text-slate-800">
          {t.emoji} {t.label}
        </span>
        {rec ? (
          <span className="absolute top-2 right-2 text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-600 text-white">Đề xuất</span>
        ) : (
          <span className="absolute top-2 right-2 text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-700 text-white">Đối tác mới</span>
        )}
        <span className="absolute bottom-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/55 text-white">
          {place.photos.length} ảnh • vuốt xem
        </span>
      </button>
      <div className="p-2.5 space-y-1.5">
        <div className="text-xs font-black text-slate-900 truncate">{place.name}</div>
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-black text-amber-600">★ {place.rating ? place.rating.toFixed(1) : 'Mới'}</span>
          <span className="text-slate-500">
            {place.reviews} đánh giá • {place.visits} lượt ghé
          </span>
        </div>
        <div className="text-[10px] text-slate-500">
          Ước tính +{place.detourKm}km • dừng ~{place.stopHours}h
        </div>
        <div className="flex flex-wrap gap-1">
          {place.services.slice(0, 3).map((sv) => (
            <span key={sv} className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-800 truncate max-w-full">
              {sv}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => onOpen(place)}
            className="py-1.5 border border-slate-300 text-slate-700 text-[11px] font-black rounded-lg"
          >
            Chi tiết
          </button>
          <button
            type="button"
            disabled={added && !canCancel}
            onClick={() => (added ? onRemove(place) : onAdd(place))}
            aria-label={added && canCancel ? `Hủy thêm ${place.name} khỏi hành trình` : undefined}
            className={`py-1.5 text-[11px] font-black rounded-lg text-white ${
              added ? (canCancel ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-500') : 'bg-orange-600 hover:bg-orange-700'
            }`}
          >
            {added ? (canCancel ? 'Hủy thêm' : '✓ Đã thêm') : '+ Thêm'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Khung "Đề xuất trên hành trình": vuốt ngang để xem các địa điểm khác
function PlaceSuggestionsPanel({ places, destId, addedIds, cancellableIds, onAdd, onRemove, onOpen }) {
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [isExpanded, setIsExpanded] = useState(false);
  const relevant = places.filter(
    (p) => p.status === 'APPROVED' && (p.nearDestId === destId || p.nearDestId === 'ROUTE') && (typeFilter === 'ALL' || p.type === typeFilter)
  );
  const recommended = relevant
    .filter(isRecommendedPlace)
    .sort((a, b) => b.rating - a.rating || b.visits - a.visits);
  const others = relevant.filter((p) => !isRecommendedPlace(p)).sort((a, b) => b.visits - a.visits);
  const list = [...recommended, ...others];
  return (
    <div className="space-y-2 bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-200 rounded-2xl p-3">
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls="route-place-suggestions"
        onClick={() => setIsExpanded((previous) => !previous)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span>
          <span className="block text-xs font-black text-orange-900">Đề xuất trên hành trình</span>
          <span className="block text-[10px] text-orange-800/80">
            Địa điểm đối tác • mục phụ, mở khi cần
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="text-[10px] font-black bg-white border border-orange-300 text-orange-800 px-2 py-0.5 rounded-full">
            {list.length} điểm
          </span>
          {isExpanded ? <ChevronUp className="h-4 w-4 text-orange-800" /> : <ChevronDown className="h-4 w-4 text-orange-800" />}
        </span>
      </button>
      {isExpanded && (
        <div id="route-place-suggestions" className="space-y-2 pt-1">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: 'none' }}>
            {[{ id: 'ALL', label: 'Tất cả', emoji: '✨' }, ...Object.entries(PLACE_TYPES).map(([id, v]) => ({ id, label: v.label, emoji: v.emoji }))].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setTypeFilter(c.id)}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  typeFilter === c.id ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                {c.emoji} {c.label}
              </button>
            ))}
          </div>
          {list.length === 0 ? (
            <div className="text-[11px] text-slate-500 text-center py-4">Chưa có địa điểm đối tác phù hợp ở khu vực này.</div>
          ) : (
            <div className="flex gap-2.5 overflow-x-auto pb-1" style={{ scrollSnapType: 'x mandatory', scrollbarWidth: 'none' }}>
              {list.map((p) => (
                <PlaceCard
                  key={p.id}
                  place={p}
                  added={addedIds.includes(p.id)}
                  canCancel={cancellableIds.includes(p.id)}
                  onAdd={onAdd}
                  onRemove={onRemove}
                  onOpen={onOpen}
                />
              ))}
            </div>
          )}
          <div className="text-[10px] text-slate-500">
            Địa điểm lên mục "Đề xuất" khi đạt từ {RECOMMEND_MIN_RATING}★ và {RECOMMEND_MIN_VISITS} lượt khách ghé trở lên.
          </div>
        </div>
      )}
    </div>
  );
}

function RouteMapPreview({ stops }: { stops: Array<{ id: string; label: string; lat: number; lng: number }> }) {
  const firstStop = stops[0];
  if (!firstStop || stops.length < 2) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-sky-200 bg-slate-950">
      <div className="px-3 py-2 text-xs font-black text-white">Xem các điểm trên bản đồ</div>
      <div className="relative h-64">
        <React.Suspense
          fallback={<div className="flex h-full items-center justify-center text-xs font-bold text-sky-200">Đang tải bản đồ...</div>}
        >
          <OpenStreetMapLiveMap
            stops={stops}
            driverPosition={{
              lat: firstStop.lat,
              lng: firstStop.lng,
              accuracyMeters: 0,
              speedKmh: 0,
              updatedAt: Date.now(),
            }}
            showDriverMarker={false}
          />
        </React.Suspense>
      </div>
      <p className="px-3 py-2 text-[10px] text-slate-300">Bản đồ © OpenStreetMap contributors</p>
    </section>
  );
}

function LocationSearchResults({
  results,
  error,
  searching,
  onSelect,
}: {
  results: LocationSearchResult[];
  error: string;
  searching: boolean;
  onSelect: (result: LocationSearchResult) => void;
}) {
  if (!searching && !error && results.length === 0) return null;

  return (
    <div className="mt-2 overflow-hidden rounded-xl border border-sky-200 bg-white">
      {searching && <div className="px-3 py-2 text-xs text-slate-600" role="status">Đang tìm vị trí trên OpenStreetMap...</div>}
      {error && <div className="px-3 py-2 text-xs font-semibold text-red-700" role="alert">{error}</div>}
      {results.map((result) => (
        <button
          key={result.place_id}
          type="button"
          onClick={() => onSelect(result)}
          className="block w-full border-t border-slate-100 px-3 py-2.5 text-left text-xs font-semibold text-slate-800 hover:bg-sky-50"
        >
          <span className="block">{result.display_name}</span>
          <span className="mt-0.5 block text-[10px] font-mono text-slate-500">
            {Number(result.lat).toFixed(6)}, {Number(result.lon).toFixed(6)}
          </span>
        </button>
      ))}
    </div>
  );
}

function PlaceDetailSheet({ place, added, canCancel, onAdd, onRemove, onClose, pax }) {
  const t = PLACE_TYPES[place.type] || PLACE_TYPES.RESTAURANT;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end justify-center">
      <div className="bg-white w-full max-w-md rounded-t-3xl max-h-[95vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-slate-950 text-white px-3 py-2.5 flex items-center gap-2 rounded-t-3xl">
          <BackButton onClick={onClose} />
          <div className="min-w-0">
            <div className="text-sm font-black truncate">{place.name}</div>
            <div className="text-[11px] text-slate-400">
              {t.emoji} {t.label}
            </div>
          </div>
        </div>
        <PlaceGallery photos={place.photos} type={place.type} heightClass="h-56" />
        <div className="p-4 space-y-3.5">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-2">
              <div className="text-base font-black text-amber-600">★ {place.rating ? place.rating.toFixed(1) : '—'}</div>
              <div className="text-[10px] text-slate-500">{place.reviews} đánh giá</div>
            </div>
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-2">
              <div className="text-base font-black text-sky-700">{place.visits}</div>
              <div className="text-[10px] text-slate-500">lượt khách ghé</div>
            </div>
            <div className="bg-orange-50 border border-orange-200 rounded-xl p-2">
              <div className="text-base font-black text-orange-700">≈ +{place.detourKm}km</div>
              <div className="text-[10px] text-slate-500">ước tính • dừng ~{place.stopHours}h</div>
            </div>
          </div>
          <div className="text-xs text-slate-600 space-y-0.5">
            <div>
              <MapPin className="w-3.5 h-3.5 inline text-orange-600 mr-1" />
              {place.address}
            </div>
            <div>
              <Clock className="w-3.5 h-3.5 inline text-sky-600 mr-1" />
              Giờ mở cửa: {place.openHours}
            </div>
            <div>Chi tiêu trung bình: {formatVND(place.avgSpend)}/khách {pax ? `(đoàn ${pax} khách ≈ ${formatVND(place.avgSpend * pax)})` : ''}</div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-slate-700 mb-1.5">Dịch vụ phục vụ khách (do địa điểm kê khai)</div>
            <div className="flex flex-wrap gap-1.5">
              {place.services.map((sv) => (
                <span key={sv} className="text-[11px] font-bold px-2 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  ✓ {sv}
                </span>
              ))}
            </div>
          </div>
          {place.goods && (
            <div className="text-xs bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-amber-900">
              <strong>Hàng hóa / đặc sản bán tại chỗ:</strong> {place.goods}
            </div>
          )}
          {place.isDemo && <div className="text-[10px] text-slate-400">Dữ liệu minh họa để dùng thử.</div>}
          <button
            type="button"
            disabled={added && !canCancel}
            onClick={() => (added ? onRemove(place) : onAdd(place))}
            className={`w-full py-3.5 rounded-xl text-white font-black text-sm ${
              added ? (canCancel ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-500') : 'bg-orange-600 hover:bg-orange-700'
            }`}
          >
            {added ? (canCancel ? 'Hủy yêu cầu ghé điểm này' : '✓ Đã thêm vào hành trình') : '+ Thêm vào hành trình của tôi'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Bản đồ chỉ đường nội bộ từ vị trí tài xế tới địa điểm đối tác (MapLibre + OSM)
function PlaceNavMap({ from, to, placeName, onArrived, onClose }) {
  const mapEl = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const [routeKm, setRouteKm] = useState<number | null>(null);
  const [mapError, setMapError] = useState('');
  const [tileError, setTileError] = useState('');
  const [routeError, setRouteError] = useState('');
  const straightKm = haversineKm(from.lat, from.lng, to.lat, to.lng) * 1.3;
  const km = routeKm || straightKm;
  const mins = Math.max(1, Math.round((km / 40) * 60));

  useEffect(() => {
    if (!mapEl.current) return undefined;
    let map: MapLibreMap | null = null;
    let controller: AbortController | null = null;
    try {
      map = new Map({
        container: mapEl.current,
        style: OSM_RASTER_STYLE,
        center: [from.lng, from.lat],
        zoom: 12,
        attributionControl: true,
      });
      mapRef.current = map;
      map.on('error', () => {
        setTileError('Không thể tải một số ô bản đồ nền OpenStreetMap.');
      });
      createMapMarker(map, from.lng, from.lat, 'Xe của bạn', '#16a34a');
      createMapMarker(map, to.lng, to.lat, placeName, '#ea580c');
      const setLine = (coordinates: number[][], dashed = false) => {
        if (map?.getLayer('nav-route-line')) map.removeLayer('nav-route-line');
        if (map?.getSource('nav-route-source')) map.removeSource('nav-route-source');
        map?.addSource('nav-route-source', {
          type: 'geojson',
          data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } },
        });
        map?.addLayer({
          id: 'nav-route-line',
          type: 'line',
          source: 'nav-route-source',
          paint: {
            'line-color': '#0284c7',
            'line-width': dashed ? 4 : 5,
            'line-opacity': 0.9,
            ...(dashed ? { 'line-dasharray': [2, 2] } : {}),
          },
        });
      };
      setLine([[from.lng, from.lat], [to.lng, to.lat]], true);
      fitMapBounds(map, [[from.lng, from.lat], [to.lng, to.lat]]);
      setMapError('');
      setTileError('');
      setRouteError('');
      setRouteKm(null);
      setReady(true);

      controller = new AbortController();
      const routeUrl = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=false`;
      const loadRoute = async () => {
        try {
          const response = await fetch(routeUrl, { signal: controller?.signal });
          if (!response.ok) throw new Error(`Tuyến đường không khả dụng (HTTP ${response.status}).`);
          const route = parseOsrmRoute(await response.json());
          if (!route) throw new Error('Dịch vụ định tuyến không trả về tuyến đường hợp lệ.');
          if (controller?.signal.aborted || !map) return;
          const routeCoordinates = route.coordinates.map(([lng, lat]) => [lng, lat] as [number, number]);
          setLine(routeCoordinates);
          fitMapBounds(map, routeCoordinates);
          setRouteKm(route.distance / 1000);
          setRouteError('');
        } catch (error) {
          if (!controller?.signal.aborted) {
            setRouteError(
              `${error instanceof Error ? error.message : 'Không thể tải tuyến đường.'} Đường nét đứt là đường thẳng tham khảo.`
            );
          }
        }
      };
      void loadRoute();
    } catch (error) {
      map?.remove();
      mapRef.current = null;
      setMapError(error instanceof Error ? error.message : 'Không thể khởi tạo bản đồ.');
    }

    return () => {
      controller?.abort();
      map?.remove();
      mapRef.current = null;
    };
  }, [from.lat, from.lng, to.lat, to.lng, placeName]);

  return (
    <div className="fixed inset-0 z-50 bg-white flex flex-col">
      <div className="bg-slate-950 text-white px-3 py-2.5 flex items-center gap-2">
        <BackButton onClick={onClose} />
        <div className="min-w-0">
          <div className="text-sm font-black truncate">Chỉ đường: {placeName}</div>
          <div className="text-[11px] text-slate-400">OpenStreetMap • định tuyến OSRM</div>
        </div>
      </div>
      <div className="flex-1 relative bg-slate-200">
        <div ref={mapEl} className="absolute inset-0" />
        {!ready && <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-500">Đang tải bản đồ...</div>}
        {mapError && <div className="absolute inset-0 flex items-center justify-center bg-slate-900/90 p-4 text-center text-xs font-semibold text-amber-200" role="alert">{mapError}</div>}
        {tileError && !mapError && <div className="absolute left-2 right-2 top-2 rounded-lg bg-amber-100 px-3 py-2 text-[11px] font-semibold text-amber-900" role="status">{tileError}</div>}
        {routeError && !mapError && <div className={`absolute left-2 right-2 rounded-lg bg-amber-100 px-3 py-2 text-[11px] font-semibold text-amber-900 ${tileError ? 'top-12' : 'top-2'}`} role="status">{routeError}</div>}
      </div>
      <div className="p-3 space-y-2 border-t border-slate-200 bg-white">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-black text-slate-900">{km.toFixed(1)} km</div>
            <div className="text-xs text-slate-500">~{mins} phút • đang chỉ đường tới điểm ghé</div>
          </div>
          <a
            href={`https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(`${from.lat},${from.lng};${to.lat},${to.lng}`)}`}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-bold underline text-sky-700"
          >
            Mở chỉ đường OpenStreetMap
          </a>
        </div>
        <button type="button" onClick={onArrived} className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl">
          Đã đến nơi
        </button>
      </div>
    </div>
  );
}

// ===================== ĐĂNG NHẬP SINH TRẮC HỌC / LƯU TÀI KHOẢN =====================
const SAVED_ACCOUNT_KEY = 'travelcar.savedAccount.v1';
const VIETNAM_BANKS = [
  'Vietcombank',
  'BIDV',
  'VietinBank',
  'Agribank',
  'MB Bank',
  'Techcombank',
  'ACB',
  'VPBank',
  'Sacombank',
  'TPBank',
  'SHB',
  'HDBank',
  'VIB',
  'MSB',
  'OCB',
  'SeABank',
  'LPBank',
  'Eximbank',
  'ABBank',
  'Nam A Bank',
  'VietABank',
  'Bac A Bank',
  'PVcomBank',
  'BVBank',
  'SCB',
];
const isValidCardNumber = (value) => {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
};
const DEMO_SESSION_KEY = 'travelcar.demoSession.v1';
const DEMO_ROLES = ['CUSTOMER', 'PARTNER', 'PLACE'];
let memorySavedAccount = null;

const loadDemoSession = () => {
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (
      !session?.user?.isDemo ||
      !DEMO_ROLES.includes(session.user.role) ||
      !DEMO_ROLES.includes(session.activeAppRole)
    ) {
      window.localStorage.removeItem(DEMO_SESSION_KEY);
      return null;
    }
    return session;
  } catch (error) {
    console.error('Không thể khôi phục phiên demo TRAVEL CAR.', error);
    return null;
  }
};

const persistDemoSession = (user, activeAppRole) => {
  try {
    if (!user?.isDemo) {
      window.localStorage.removeItem(DEMO_SESSION_KEY);
      return;
    }
    window.localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify({ user, activeAppRole }));
  } catch (error) {
    console.error('Không thể lưu phiên demo TRAVEL CAR.', error);
  }
};

const loadSavedAccount = () => {
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNT_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    // localStorage bị chặn (một số trình xem trước) => dùng bộ nhớ tạm
  }
  return memorySavedAccount;
};
const persistSavedAccount = (acc) => {
  memorySavedAccount = acc;
  try {
    window.localStorage.setItem(SAVED_ACCOUNT_KEY, JSON.stringify(acc));
  } catch (e) {
    // bỏ qua
  }
};
const removeSavedAccount = () => {
  memorySavedAccount = null;
  try {
    window.localStorage.removeItem(SAVED_ACCOUNT_KEY);
  } catch (e) {
    // bỏ qua
  }
};

const passkeySupported = () =>
  typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials && !!window.crypto;
const toB64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (str) => {
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

// Face ID / vân tay của máy qua WebAuthn (passkey). Bản thật PHẢI xác minh chữ ký trên máy chủ.
const registerPasskey = async (user) => {
  const challenge = window.crypto.getRandomValues(new Uint8Array(32));
  const id = user.phone || user.email || 'travelcar-user';
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'TRAVEL CAR' },
      user: { id: new TextEncoder().encode(id), name: id, displayName: user.name || 'Người dùng TRAVEL CAR' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
      timeout: 60000,
    },
  });
  if (!(cred instanceof PublicKeyCredential)) {
    throw new Error('Thiết bị không tạo được thông tin xác thực passkey.');
  }
  return toB64url(cred.rawId);
};
const verifyPasskey = async (credId) => {
  const challenge = window.crypto.getRandomValues(new Uint8Array(32));
  await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [{ type: 'public-key', id: fromB64url(credId) }],
      userVerification: 'required',
      timeout: 60000,
    },
  });
  return true;
};

// Quét mặt bằng camera trước (DEMO: chưa so khớp khuôn mặt thật)
function FaceScanModal({ title, onSuccess, onCancel }) {
  const videoRef = React.useRef(null);
  const streamRef = React.useRef(null);
  const [phase, setPhase] = useState('ASKING'); // ASKING | SCANNING | OK | ERROR
  const [progress, setProgress] = useState(0);
  const [errMsg, setErrMsg] = useState('');
  const [simulate, setSimulate] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-camera-api');
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setPhase('SCANNING');
      } catch (e) {
        if (!cancelled) {
          setErrMsg('Không mở được camera (chưa cấp quyền hoặc thiết bị không hỗ trợ).');
          setPhase('ERROR');
        }
      }
    };
    start();
    return () => {
      cancelled = true;
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (phase !== 'SCANNING') return undefined;
    setProgress(0);
    const t = setInterval(() => {
      setProgress((p) => {
        if (p >= 100) return 100;
        return p + 4;
      });
    }, 90);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (progress >= 100 && phase === 'SCANNING') {
      setPhase('OK');
      const t = setTimeout(onSuccess, 700);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [progress, phase]);

  const ring = phase === 'OK' ? 'border-emerald-400' : phase === 'ERROR' ? 'border-red-400' : 'border-sky-400';
  return (
    <div className="fixed inset-0 z-[80] bg-black/90 flex flex-col items-center justify-center p-6 text-white text-center">
      <div className="text-base font-black mb-1">{title}</div>
      <div className="text-xs text-slate-300 mb-5">
        {phase === 'OK' ? 'Xác thực thành công' : phase === 'ERROR' ? errMsg : 'Đưa khuôn mặt vào khung tròn và giữ yên'}
      </div>
      <div className={`relative w-60 h-60 rounded-full overflow-hidden border-4 ${ring} bg-slate-800`}>
        <video ref={videoRef} playsInline muted className="w-full h-full object-cover" style={{ transform: 'scaleX(-1)' }} />
        {(phase === 'SCANNING' || (simulate && phase !== 'OK')) && (
          <div className="absolute left-0 right-0 h-0.5 bg-sky-300/90" style={{ top: `${progress}%` }} />
        )}
        {phase === 'OK' && (
          <div className="absolute inset-0 flex items-center justify-center bg-emerald-600/60">
            <CheckCircle2 className="w-20 h-20 text-white" />
          </div>
        )}
      </div>
      {phase === 'SCANNING' && (
        <div className="w-60 h-1.5 bg-white/20 rounded-full mt-4 overflow-hidden">
          <div className="h-full bg-sky-400" style={{ width: `${Math.min(100, progress)}%` }} />
        </div>
      )}
      {phase === 'ERROR' && !simulate && (
        <button
          type="button"
          onClick={() => {
            setSimulate(true);
            setPhase('SCANNING');
          }}
          className="mt-4 px-4 py-2 bg-sky-600 rounded-xl text-xs font-black"
        >
          Quét giả lập (không dùng camera)
        </button>
      )}
      <button type="button" onClick={onCancel} className="mt-4 text-xs font-bold text-slate-300 underline">
        Hủy / dùng mã OTP
      </button>
      <p className="text-[10px] text-slate-500 mt-4 max-w-xs">
        Bản dùng thử: chưa so khớp khuôn mặt thật. Bản chính thức dùng Face ID / vân tay của máy (WebAuthn) và xác minh trên máy chủ.
      </p>
    </div>
  );
}

// ===================== ỨNG DỤNG ĐỐI TÁC ĐỊA ĐIỂM =====================
function PlacePartnerScreen({ user, places, setPlaces, placeStops, onLogout, toast }) {
  const mine = places.filter((p) => p.ownerPhone === user.phone);
  const [view, setView] = useState(mine.length ? 'HOME' : 'REGISTER'); // HOME | REGISTER
  const [form, setForm] = useState({
    name: user.companyName || '',
    type: 'RESTAURANT',
    mapsLink: '',
    address: '',
    openHours: '08:00 – 22:00',
    avgSpend: '200000',
    goods: '',
    customService: '',
    services: [],
    agree: false,
  });
  const [coords, setCoords] = useState(null);
  const [err, setErr] = useState('');
  const [newService, setNewService] = useState('');

  const setF = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const toggleService = (sv) =>
    setF({ services: form.services.includes(sv) ? form.services.filter((x) => x !== sv) : [...form.services, sv] });

  const handleReadLink = () => {
    const c = parseMapsLink(form.mapsLink);
    if (!c) {
      setCoords(null);
      setErr('Không đọc được toạ độ. Hãy dán link Google Maps dạng .../@21.02,105.85 (link rút gọn maps.app.goo.gl cần mở rộng trước) hoặc nhập "vĩ độ, kinh độ".');
      return;
    }
    setErr('');
    setCoords(c);
  };

  const handleSubmit = () => {
    if (!form.name.trim()) return setErr('Vui lòng nhập tên địa điểm.');
    if (!coords) return setErr('Vui lòng dán link Google Maps và bấm "Đọc toạ độ".');
    if (!form.address.trim()) return setErr('Vui lòng nhập địa chỉ.');
    const all = [...form.services, ...(form.customService.trim() ? [form.customService.trim()] : [])];
    if (all.length === 0) return setErr('Vui lòng kê khai ít nhất 1 dịch vụ phục vụ khách.');
    if (!form.agree) return setErr(`Bạn cần đồng ý hoa hồng ${PLATFORM_COMMISSION_PCT}% cho sàn.`);
    // gán địa điểm vào điểm đến gần nhất trong hệ thống
    let nearest = PLACE_SUGGESTIONS[0];
    let best = Infinity;
    PLACE_SUGGESTIONS.forEach((d) => {
      const dist = haversineKm(coords.lat, coords.lng, d.lat, d.lng);
      if (dist < best) {
        best = dist;
        nearest = d;
      }
    });
    const created = {
      id: `pl-${Date.now()}`,
      ownerPhone: user.phone,
      type: form.type,
      name: form.name.trim(),
      address: form.address.trim(),
      lat: coords.lat,
      lng: coords.lng,
      nearDestId: best <= 40 ? nearest.id : 'ROUTE',
      detourKm: Math.min(30, Math.max(1, Math.round(best * 1.3))),
      stopHours: 1.5,
      openHours: form.openHours,
      avgSpend: Number(form.avgSpend) || 150000,
      rating: 0,
      reviews: 0,
      visits: 0,
      services: all,
      goods: form.goods.trim(),
      commissionPct: PLATFORM_COMMISSION_PCT,
      status: 'PENDING',
      photos: placePhotos(form.type),
      isDemo: false,
    };
    setPlaces((prev) => [created, ...prev]);
    setErr('');
    setCoords(null);
    setView('HOME');
  };

  const inputCls = 'w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-white';
  return (
    <div className="place-partner-shell min-h-screen bg-slate-950 text-slate-100 font-sans pb-10">
      <header className="place-partner-header bg-slate-900 text-white px-4 py-3 z-30 border-b border-slate-800 flex items-center gap-2">
        {view === 'REGISTER' && mine.length > 0 && <BackButton onClick={() => setView('HOME')} />}
        <div className="flex min-w-0 flex-1 items-center gap-2">
        <img src="/travel-car-mark.png" alt="" className="h-8 w-8 shrink-0 rounded-lg bg-sky-50 p-1" />
        <div className="min-w-0">
          <div className="text-sm font-black text-cyan-200 truncate">TRAVEL CAR • Đối tác địa điểm</div>
          <div className="text-[11px] text-slate-300 truncate">
            {user.companyName || user.name} • {user.phone}
          </div>
          </div>
        </div>
        <button type="button" onClick={onLogout} title="Đăng xuất" className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:bg-red-900/60 hover:text-red-200">
          <LogOut className="w-4 h-4" />
        </button>
      </header>
      {toast && (
        <div className="px-4 mt-3">
          <div className="bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl">{toast}</div>
        </div>
      )}

      <main className="px-4 mt-4 space-y-4">
        {view === 'REGISTER' ? (
          <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5">
            <h2 className="text-base font-black text-slate-900">Đăng ký địa điểm đối tác</h2>
            <p className="text-xs text-slate-500">
              Kết nối từ Google Maps: dán link vị trí để app đặt địa điểm của bạn lên hành trình của khách.
            </p>
            <input type="text" value={form.name} onChange={(e) => setF({ name: e.target.value })} placeholder="Tên địa điểm *" className={inputCls} />
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(PLACE_TYPES).map(([id, t]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setF({ type: id })}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border ${form.type === id ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-700 border-slate-300'}`}
                >
                  {t.emoji} {t.label}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={form.mapsLink}
                  onChange={(e) => setF({ mapsLink: e.target.value })}
                  placeholder="Dán link Google Maps hoặc 'vĩ độ, kinh độ' *"
                  className={`${inputCls} flex-1`}
                />
                <button type="button" onClick={handleReadLink} className="px-3 bg-slate-800 text-white text-xs font-black rounded-xl shrink-0">
                  Đọc toạ độ
                </button>
              </div>
              {coords && (
                <div className="text-[11px] font-bold text-emerald-700">
                  ✓ Đã kết nối vị trí: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                </div>
              )}
            </div>
            <input type="text" value={form.address} onChange={(e) => setF({ address: e.target.value })} placeholder="Địa chỉ *" className={inputCls} />
            <div className="grid grid-cols-2 gap-2">
              <input type="text" value={form.openHours} onChange={(e) => setF({ openHours: e.target.value })} placeholder="Giờ mở cửa" className={inputCls} />
              <input type="number" value={form.avgSpend} onChange={(e) => setF({ avgSpend: e.target.value })} placeholder="Chi tiêu TB/khách (đ)" className={inputCls} />
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-black uppercase text-slate-700">Kê khai dịch vụ phục vụ khách *</div>
              <div className="flex flex-wrap gap-1.5">
                {PLACE_SERVICE_OPTIONS.map((sv) => (
                  <button
                    key={sv}
                    type="button"
                    onClick={() => toggleService(sv)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${form.services.includes(sv) ? 'bg-sky-600 text-white border-sky-600' : 'bg-white text-slate-700 border-slate-300'}`}
                  >
                    {form.services.includes(sv) ? '✓ ' : ''}
                    {sv}
                  </button>
                ))}
              </div>
              <input type="text" value={form.customService} onChange={(e) => setF({ customService: e.target.value })} placeholder="Dịch vụ khác (tự ghi)" className={inputCls} />
              <input type="text" value={form.goods} onChange={(e) => setF({ goods: e.target.value })} placeholder="Hàng hóa / đặc sản bán thêm cho khách (nếu có)" className={inputCls} />
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1">
              <div className="font-black">Hoa hồng hợp tác (mẫu)</div>
              <div>• Địa điểm trả sàn <strong>{PLATFORM_COMMISSION_PCT}%</strong> doanh thu từ khách do app đưa tới.</div>
              <div>• Sàn chia lại <strong>{DRIVER_SHARE_OF_COMMISSION_PCT}%</strong> hoa hồng đó cho tài xế đưa khách tới.</div>
              <div>• Địa điểm lên mục "Đề xuất" khi đạt từ {RECOMMEND_MIN_RATING}★ và {RECOMMEND_MIN_VISITS} lượt khách ghé.</div>
            </div>
            <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" checked={form.agree} onChange={(e) => setF({ agree: e.target.checked })} className="mt-0.5" />
              <span>Tôi đồng ý điều khoản hợp tác và mức hoa hồng trên.</span>
            </label>
            {err && <div className="text-xs font-bold text-red-600">{err}</div>}
            <button type="button" onClick={handleSubmit} className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl">
              Gửi đăng ký chờ duyệt
            </button>
          </section>
        ) : (
          <>
            {mine.map((pl) => {
              const t = PLACE_TYPES[pl.type] || PLACE_TYPES.RESTAURANT;
              const stops = placeStops.filter((st) => st.placeId === pl.id);
              return (
                <section key={pl.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                  <PlaceGallery photos={pl.photos} type={pl.type} heightClass="h-36" />
                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-black text-slate-900">{pl.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {t.emoji} {t.label} • {pl.address}
                        </div>
                      </div>
                      <span className={`shrink-0 text-[10px] font-black px-2 py-1 rounded-full ${pl.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {pl.status === 'APPROVED' ? 'Đã duyệt' : 'Chờ duyệt'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-2">
                        <div className="text-base font-black text-amber-600">★ {pl.rating ? pl.rating.toFixed(1) : '—'}</div>
                        <div className="text-[10px] text-slate-500">{pl.reviews} đánh giá</div>
                      </div>
                      <div className="bg-sky-50 border border-sky-200 rounded-xl p-2">
                        <div className="text-base font-black text-sky-700">{pl.visits}</div>
                        <div className="text-[10px] text-slate-500">lượt ghé</div>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
                        <div className="text-base font-black text-slate-800">{pl.commissionPct}%</div>
                        <div className="text-[10px] text-slate-500">hoa hồng sàn</div>
                      </div>
                    </div>

                    <div className="text-[11px] bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-600">
                      {isRecommendedPlace(pl)
                        ? 'Địa điểm của bạn đang nằm trong mục "Đề xuất trên hành trình".'
                        : pl.status === 'APPROVED'
                        ? `Cần đạt ${RECOMMEND_MIN_RATING}★ và ${RECOMMEND_MIN_VISITS} lượt ghé để lên mục "Đề xuất" (hiện ${pl.visits} lượt).`
                        : 'Sau khi được duyệt, địa điểm sẽ xuất hiện cho khách chọn trên hành trình.'}
                    </div>

                    <div>
                      <div className="text-xs font-black uppercase text-slate-700 mb-1.5">Dịch vụ đã kê khai</div>
                      <div className="flex flex-wrap gap-1.5">
                        {pl.services.map((sv) => (
                          <span key={sv} className="inline-flex items-center gap-1 text-[11px] font-bold pl-2 pr-1 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {sv}
                            <button
                              type="button"
                              onClick={() =>
                                setPlaces((prev) => prev.map((p) => (p.id === pl.id ? { ...p, services: p.services.filter((x) => x !== sv) } : p)))
                              }
                              className="w-4 h-4 rounded-full bg-emerald-200 text-emerald-900 text-[10px] leading-none"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-1.5 mt-2">
                        <input
                          type="text"
                          value={newService}
                          onChange={(e) => setNewService(e.target.value)}
                          placeholder="Thêm dịch vụ mới..."
                          className="flex-1 border border-slate-300 rounded-lg px-2.5 py-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const v = newService.trim();
                            if (!v) return;
                            setPlaces((prev) => prev.map((p) => (p.id === pl.id && !p.services.includes(v) ? { ...p, services: [...p.services, v] } : p)));
                            setNewService('');
                          }}
                          className="px-3 bg-emerald-600 text-white text-xs font-black rounded-lg"
                        >
                          Thêm
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-black uppercase text-slate-700 mb-1.5">Xe sắp tới địa điểm ({stops.length})</div>
                      {stops.length === 0 ? (
                        <div className="text-[11px] text-slate-500">Chưa có chuyến nào chọn ghé địa điểm của bạn.</div>
                      ) : (
                        <div className="space-y-1.5">
                          {stops.map((st) => (
                            <div key={st.id} className="flex items-center justify-between text-xs bg-orange-50 border border-orange-200 rounded-xl p-2.5">
                              <span className="font-bold text-slate-800">
                                Đoàn khách • dự kiến chi {formatVND(st.estSpend || 0)}
                              </span>
                              <span className="text-[10px] font-black text-orange-800">
                                {st.navStatus === 'ARRIVED' ? 'Đã ghé' : st.navStatus === 'NAVIGATING' ? 'Xe đang tới' : st.status === 'APPROVED' ? 'Đã duyệt' : 'Chờ tài xế'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {pl.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => setPlaces((prev) => prev.map((p) => (p.id === pl.id ? { ...p, status: 'APPROVED' } : p)))}
                        className="w-full py-2.5 border-2 border-dashed border-emerald-400 text-emerald-700 text-xs font-black rounded-xl"
                      >
                        [Demo] Mô phỏng admin duyệt địa điểm
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setErr('');
                setView('REGISTER');
              }}
              className="w-full py-3 bg-white border-2 border-emerald-500 text-emerald-700 font-black text-sm rounded-xl"
            >
              + Đăng ký thêm địa điểm
            </button>
          </>
        )}
      </main>
    </div>
  );
}

function createTrackingToken() {
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function compressVehiclePhoto(file) {
  const supportedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!supportedTypes.includes(file.type)) {
    throw new Error('Ảnh cần ở định dạng JPG, PNG hoặc WebP.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Ảnh gốc quá lớn (tối đa 15 MB).');
  }

  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('Không thể đọc ảnh này. Hãy chọn lại ảnh JPG, PNG hoặc WebP.');
  }
  const maxDimension = 1600;
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    image.close();
    throw new Error('Không thể xử lý ảnh trên thiết bị này.');
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('Không thể nén ảnh.'))),
      'image/jpeg',
      0.84
    );
  });
  if (blob.size > 2 * 1024 * 1024) {
    throw new Error('Ảnh sau khi nén vẫn quá lớn. Hãy chọn ảnh khác.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Không thể đọc tệp ảnh.'));
    };
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.readAsDataURL(blob);
  });
}

const APP_HEADER_SLIDES = [
  {
    src: '/halong-sunny.jpg',
    position: 'center',
    destination: 'Vịnh Hạ Long',
    credit: 'Disdero • CC BY-SA 3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Ha_Long_Bay_on_a_sunny_day.jpg',
  },
  {
    src: '/chua-huong-river.jpg',
    position: 'center 72%',
    destination: 'Chùa Hương',
    credit: 'Richard Mortel • CC BY 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:River_journey_to_the_Perfume_Pagoda,_Vietnam_(13)_(37632743875).jpg',
  },
  {
    src: '/da-nang-son-tra.jpg',
    position: 'center',
    destination: 'Bán đảo Sơn Trà, Đà Nẵng',
    credit: 'lumoplank • CC0',
    source: 'https://commons.wikimedia.org/wiki/File:Ba_Na_Hills_and_Da_Nang_-_DaNang10237.jpg',
  },
  {
    src: '/khanh-hoa-nha-trang.jpg',
    position: 'center',
    destination: 'Nha Trang, Khánh Hòa',
    credit: 'Kevin King • CC BY 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:Nha_Trang_from_under_canopy.jpg',
  },
  {
    src: '/hanoi-hoan-kiem.jpg',
    position: 'center',
    destination: 'Hồ Hoàn Kiếm, Hà Nội',
    credit: 'Christophe95 • CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Hoan_Kiem_Lake_at_night_1.jpg',
  },
  {
    src: '/ho-chi-minh-city.jpg',
    position: 'center',
    destination: 'TP. Hồ Chí Minh',
    credit: 'dronepicr • CC BY 2.0',
    source: 'https://commons.wikimedia.org/wiki/File:Ho_Chi_Minh_city_(39514086172).jpg',
  },
];

function AppHeaderSlideshow() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(true);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % (APP_HEADER_SLIDES.length + 1));
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const activeSlide = APP_HEADER_SLIDES[activeIndex % APP_HEADER_SLIDES.length];
  return (
    <>
      <div
        aria-hidden="true"
        onTransitionEnd={() => {
          if (activeIndex !== APP_HEADER_SLIDES.length) return;
          setTransitionEnabled(false);
          setActiveIndex(0);
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => setTransitionEnabled(true));
          });
        }}
        style={{
          transform: `translateX(-${activeIndex * 100}%)`,
          transition: transitionEnabled ? undefined : 'none',
        }}
        className="pointer-events-none absolute inset-0 flex will-change-transform transition-transform duration-1000 ease-in-out motion-reduce:transition-none"
      >
        {[...APP_HEADER_SLIDES, APP_HEADER_SLIDES[0]].map((slide, index) => (
          <img
            key={`${slide.src}-${index}`}
            src={slide.src}
            alt=""
            style={{ objectPosition: slide.position }}
            className="h-full w-full flex-none object-cover"
          />
        ))}
      </div>
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/65 to-slate-950/50" />
      <a
        href={activeSlide.source}
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-1 right-4 z-20 text-[8px] font-medium text-white/75 drop-shadow hover:text-white"
      >
        {activeSlide.destination} • Ảnh: {activeSlide.credit}
      </a>
    </>
  );
}

function App() {
  const [initialDemoSession] = useState(loadDemoSession);
  const [activeAppRole, setActiveAppRole] = useState(initialDemoSession?.activeAppRole || 'CUSTOMER');
  const [bottomTab, setBottomTab] = useState('HOME');
  const [toastMsg, setToastMsg] = useState('');
  const [trackingToken] = useState(() => {
    const sharedToken = new URLSearchParams(window.location.search).get('tracking');
    return sharedToken ?? createTrackingToken();
  });

  // Danh sách thông báo hệ thống
  const [notifications, setNotifications] = useState([
    {
      id: 'nt-1',
      title: 'Chào mừng bạn đến với TRAVEL CAR!',
      desc: 'Đặt xe du lịch 4–45 chỗ minh bạch giá sàn–trần, xác thực xe thật & hợp đồng VAT.',
      time: '08:30 hôm nay',
      unread: true,
      type: 'SYSTEM',
    },
    {
      id: 'nt-2',
      title: 'Radar thời tiết tuyến Hà Nội – Hạ Long',
      desc: 'Lộ trình thông suốt, không phát hiện sạt lở hay ngập úng trong bán kính 80km.',
      time: '08:15 hôm nay',
      unread: true,
      type: 'WEATHER',
    },
    {
      id: 'nt-3',
      title: 'Ưu đãi đoàn công ty & gia đình tháng 11',
      desc: 'Miễn phí xuất hóa đơn điện tử VAT và hỗ trợ đón tối đa 5 điểm thuận chiều.',
      time: 'Hôm qua',
      unread: false,
      type: 'PROMO',
    },
  ]);

  // Thông báo RIÊNG của nhà xe / tài xế (không dùng chung với khách)
  const [partnerNotifications, setPartnerNotifications] = useState([
    {
      id: 'pn-4',
      title: 'Xe 29B-334.19 bị khóa đấu thầu',
      desc: 'Đăng kiểm đã hết hạn 10/11/2026. Cập nhật giấy tờ ở tab Gara để mở lại.',
      time: '07:50 hôm nay',
      unread: true,
      type: 'DOC',
    },
    {
      id: 'pn-5',
      title: 'Bằng lái tài xế Bùi Thanh Tùng đã hết hạn',
      desc: 'Không thể gán tài xế này cho xe cho đến khi cập nhật bằng lái.',
      time: '07:45 hôm nay',
      unread: true,
      type: 'DOC',
    },
    {
      id: 'pn-1',
      title: 'Chào mừng nhà xe đối tác',
      desc: 'Bạn được tự do nhận hoặc bỏ qua mọi chuyến. Bỏ qua chuyến không bị trừ điểm uy tín.',
      time: '08:30 hôm nay',
      unread: true,
      type: 'SYSTEM',
    },
    {
      id: 'pn-2',
      title: 'Chuyến đang tìm xe quanh bãi xe',
      desc: 'Mở tab Chuyến để xem các chuyến đang tìm xe, sắp xếp theo khoảng cách gần bãi xe của bạn.',
      time: '08:15 hôm nay',
      unread: true,
      type: 'JOB',
    },
    {
      id: 'pn-3',
      title: 'Quy định trả khách trước 22:00',
      desc: 'Chuyến trả khách sau 22:00 được tính thêm 1 ngày để tài xế nghỉ ngơi và chuẩn bị chuyến hôm sau.',
      time: 'Hôm qua',
      unread: false,
      type: 'POLICY',
    },
  ]);

  // Thanh Radar Thời tiết thu gọn mặc định trên cùng
  const [weatherExpanded, setWeatherExpanded] = useState(false);

  // Thông tin chuyến đi chính
  const [tripForm, setTripForm] = useState({
    tripCode: 'TC-849201',
    seats: 29,
    tripMode: 'ROUND_TRIP',
    startDate: '2026-11-26',
    endDate: '2026-11-28',
    destination: PLACE_SUGGESTIONS[3],
    requireVat: true,
    zaloLinkInput: '',
    pickupTime: '06:00',
    dropoffTime: '20:00',
  });

  // Danh sách điểm đón nhiều thành viên (Multi-Point Pickup)
  const [pickupPoints, setPickupPoints] = useState([
    {
      id: 'pk-1',
      name: 'Sân bay Quốc tế Nội Bài (Nhà ga T1/T2), Hà Nội',
      lat: 21.2187,
      lng: 105.8042,
      contactName: 'Anh Minh (Trưởng đoàn)',
      contactPhone: '0901.222.333',
      passengers: 18,
      eta: '06:00',
      pickedUp: false,
    },
  ]);

  // Gợi ý địa điểm cho các trường điểm đón và điểm trả
  const [pickupSearchText, setPickupSearchText] = useState('Sân bay Quốc tế Nội Bài (Nhà ga T1/T2), Hà Nội');
  const [showPickupDropdown, setShowPickupDropdown] = useState(false);
  const [destSearchText, setDestSearchText] = useState(PLACE_SUGGESTIONS[3].name);
  const [showDestDropdown, setShowDestDropdown] = useState(false);
  const [locationPicker, setLocationPicker] = useState<{
    target: 'MAIN_PICKUP' | 'DESTINATION' | 'EXTRA_PICKUP';
    title: string;
    initialLocation: SelectedMapLocation;
  } | null>(null);

  // Form thêm điểm đón thành viên
  const [showAddPickupForm, setShowAddPickupForm] = useState(false);
  const [newPickupAddress, setNewPickupAddress] = useState('');
  const [newPickupCoordinates, setNewPickupCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [newPickupContact, setNewPickupContact] = useState('');
  const [newPickupPax, setNewPickupPax] = useState('5');

  // Trạng thái chọn khoảng ngày (Ngày đi -> Ngày về)
  const [selectingEndDate, setSelectingEndDate] = useState(false);
  const [calendarStart, setCalendarStart] = useState('2026-11-24');

  // Tài khoản đăng nhập & đăng ký (Hỗ trợ SĐT OTP, Email, Google, Apple)
  const [currentUser, setCurrentUser] = useState(initialDemoSession?.user || null);
  const [authMode, setAuthMode] = useState('LOGIN');
  const [authRole, setAuthRole] = useState('CUSTOMER');
  const [authMethod, setAuthMethod] = useState('PHONE'); // 'PHONE' | 'EMAIL'
  const [authPhone, setAuthPhone] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authCompany, setAuthCompany] = useState('');
  const [authTaxCode, setAuthTaxCode] = useState('');
  const [authAgree, setAuthAgree] = useState(false);
  const [authOtpSent, setAuthOtpSent] = useState(false);
  const [authOtp, setAuthOtp] = useState('');
  const [authError, setAuthError] = useState('');

  // Quản lý tài khoản & Thanh toán (Mục Khách hàng trong Tab Cá nhân)
  const [profileSection, setProfileSection] = useState('OVERVIEW'); // 'OVERVIEW' | 'ACCOUNT_INFO' | 'SECURITY' | 'WALLET' | 'PAYMENT_METHODS' | 'TRANSACTIONS'
  const [customerProfileForm, setCustomerProfileForm] = useState({
    fullName: 'Anh Minh',
    phone: '0901222333',
    email: 'minh.nguyen@travelcar.vn',
    address: 'Số 18 Trần Thái Tông, Cầu Giấy, Hà Nội',
    companyName: 'Công ty TNHH Du lịch & Sự kiện Ánh Dương',
    taxCode: '0109876543',
  });
  const [securityState, setSecurityState] = useState({
    twoFactorEnabled: true,
    biometricLogin: false,
    googleLinked: true,
    appleLinked: false,
    lastPasswordChange: '15/10/2026',
    newPassword: '',
    confirmPassword: '',
  });
  const [walletBalance, setWalletBalance] = useState(2500000);
  const [walletTopupInput, setWalletTopupInput] = useState('1000000');
  const [walletTopupMethodId, setWalletTopupMethodId] = useState('pm-1');
  const [paymentMethods, setPaymentMethods] = useState([
    {
      id: 'pm-1',
      type: 'BANK',
      label: 'Vietcombank • STK **** 8821',
      holder: 'NGUYEN VAN MINH',
      expiry: '',
      isDefault: true,
      badge: 'Mặc định hoàn cọc',
    },
    {
      id: 'pm-2',
      type: 'CARD',
      label: 'Thẻ Visa Debit •••• 4590',
      holder: 'NGUYEN VAN MINH',
      expiry: '',
      isDefault: false,
      badge: 'Thanh toán quốc tế',
    },
    {
      id: 'pm-3',
      type: 'EWALLET',
      label: 'Ví MoMo • 0901***333',
      holder: 'Nguyễn Văn Minh',
      expiry: '',
      isDefault: false,
      badge: 'Liên kết nhanh',
    },
  ]);
  const [showAddPaymentForm, setShowAddPaymentForm] = useState(false);
  const [newPaymentType, setNewPaymentType] = useState('BANK');
  const [newPaymentBank, setNewPaymentBank] = useState('Vietcombank');
  const [newPaymentNetwork, setNewPaymentNetwork] = useState('NAPAS');
  const [newPaymentWallet, setNewPaymentWallet] = useState('MoMo');
  const [newPaymentCardholder, setNewPaymentCardholder] = useState('');
  const [newPaymentCardNumber, setNewPaymentCardNumber] = useState('');
  const [newPaymentExpiry, setNewPaymentExpiry] = useState('');
  const [newPaymentCvv, setNewPaymentCvv] = useState('');
  const clearNewPaymentCardDetails = () => {
    setNewPaymentCardholder('');
    setNewPaymentCardNumber('');
    setNewPaymentExpiry('');
    setNewPaymentCvv('');
  };
  const [customerTransactions, setCustomerTransactions] = useState([
    {
      id: 'GD-904821',
      title: 'Nạp tiền vào Ví TRAVEL CAR',
      date: '25/11/2026 • 14:20',
      amount: 2500000,
      type: 'IN',
      method: 'Chuyển khoản VietQR',
      status: 'Thành công',
    },
    {
      id: 'GD-891204',
      title: 'Hoàn cọc chuyến TC-739104 (Ninh Bình)',
      date: '14/11/2026 • 09:15',
      amount: 1200000,
      type: 'IN',
      method: 'Hoàn về Ví TRAVEL CAR',
      status: 'Thành công',
    },
    {
      id: 'GD-880112',
      title: 'Đặt cọc thuê xe 16 chỗ Hạ Long (TC-692418)',
      date: '23/10/2026 • 16:45',
      amount: -1560000,
      type: 'OUT',
      method: 'VietQR Ngân hàng',
      status: 'Đã đối soát',
    },
  ]);

  useEffect(() => {
    if (profileSection !== 'PAYMENT_METHODS') {
      setShowAddPaymentForm(false);
      clearNewPaymentCardDetails();
    }
  }, [profileSection]);

  // Luồng đấu thầu
  const [broadcastAt, setBroadcastAt] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [myBidId, setMyBidId] = useState(null);
  const [partnerJourneyOpen, setPartnerJourneyOpen] = useState(false);

  // Đặt cọc QR, màn hình thành công, hủy chuyến
  const [paymentBid, setPaymentBid] = useState(null);
  const [paymentStep, setPaymentStep] = useState('QR');
  const [paymentStartedAt, setPaymentStartedAt] = useState(null);
  const [qrFailed, setQrFailed] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [successBid, setSuccessBid] = useState(null);
  const [cancelModal, setCancelModal] = useState({ open: false, by: null });
  const [cancelReasonId, setCancelReasonId] = useState('');
  const [cancelNote, setCancelNote] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelInfo, setCancelInfo] = useState(null);

  // Modal xem & in Hợp đồng điện tử
  const [contractModalOpen, setContractModalOpen] = useState(false);

  // Trạng thái theo dõi GPS điện thoại tài xế trực tiếp trên bản đồ nội bộ
  const [driverLiveGps, setDriverLiveGps] = useState({
    lat: DRIVER_GPS.lat,
    lng: DRIVER_GPS.lng,
    label: DRIVER_GPS.label,
    speedKmh: 42,
    progress: 0.15,
    updatedAt: 'Vừa xong',
  });
  const [forceUnlockTracking, setForceUnlockTracking] = useState(true);
  const [isSimulatingGps, setIsSimulatingGps] = useState(true);

  // Bảng chuyến của nhà xe
  const [partnerFocus, setPartnerFocus] = useState('LIST');
  const [declinedJobIds, setDeclinedJobIds] = useState([]);
  const [jobSort, setJobSort] = useState('NEAR');
  const [mockBids, setMockBids] = useState({});
  const [mockSheet, setMockSheet] = useState(null);

  useEffect(() => {
    if (!paymentBid) return undefined;
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [paymentBid]);

  useEffect(() => {
    if (!broadcastAt) return undefined;
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [broadcastAt]);

  // Trạng thái hành trình & đấu thầu
  const [tripStatus, setTripStatus] = useState('OPEN_FOR_BIDS');
  const [tripArrivedAtDestination, setTripArrivedAtDestination] = useState(false);
  const [tripReview, setTripReview] = useState({
    partnerStars: 0,
    driverStars: 0,
    comment: '',
    submitted: false,
  });
  const [bids, setBids] = useState<BidWithReviews[]>(INITIAL_BIDS);
  const [bidModelFilter, setBidModelFilter] = useState('ALL');
  const [photoModal, setPhotoModal] = useState({ open: false, bid: null, tab: 'LIVE' });

  // Kiểm tra điều kiện mở khóa theo dõi GPS trước 1 tiếng (60 phút) trước giờ đón
  const trackingWindowInfo = useMemo(() => {
    const pickupDateTime = new Date(`${tripForm.startDate}T${tripForm.pickupTime}:00`);
    const diffMins = Math.round((pickupDateTime.getTime() - nowMs) / 60000);
    const withinOneHour = diffMins <= 60;
    return {
      minutesToPickup: Math.max(0, diffMins),
      isUnlocked: forceUnlockTracking || withinOneHour || tripStatus === 'IN_PROGRESS',
    };
  }, [tripForm.startDate, tripForm.pickupTime, nowMs, forceUnlockTracking, tripStatus]);

  // Chạy mô phỏng tọa độ GPS xe di chuyển dọc lộ trình
  useEffect(() => {
    if (
      (tripStatus !== 'CONFIRMED' && tripStatus !== 'IN_PROGRESS') ||
      !trackingWindowInfo.isUnlocked ||
      !isSimulatingGps
    ) {
      return undefined;
    }

    const routeCoords = [
      { lat: DRIVER_GPS.lat, lng: DRIVER_GPS.lng },
      ...pickupPoints.map((p) => ({ lat: p.lat, lng: p.lng })),
      { lat: tripForm.destination.lat, lng: tripForm.destination.lng },
    ];

    const timer = setInterval(() => {
      setDriverLiveGps((prev) => {
        const nextProgress = prev.progress >= 0.98 ? 0.1 : prev.progress + 0.03;
        const segments = routeCoords.length - 1;
        const scaled = nextProgress * segments;
        const segIdx = Math.min(segments - 1, Math.floor(scaled));
        const localT = scaled - segIdx;
        const a = routeCoords[segIdx];
        const b = routeCoords[segIdx + 1];
        const lat = a.lat + (b.lat - a.lat) * localT;
        const lng = a.lng + (b.lng - a.lng) * localT;
        const nowStr = new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        return {
          ...prev,
          lat,
          lng,
          speedKmh: 38 + Math.round(Math.sin(nextProgress * 12) * 8),
          progress: nextProgress,
          updatedAt: nowStr,
        };
      });
    }, 2000);

    return () => clearInterval(timer);
  }, [tripStatus, trackingWindowInfo.isUnlocked, isSimulatingGps, pickupPoints, tripForm.destination]);

  const handleUseDriverDeviceGps = (position) => {
    setIsSimulatingGps(false);
    setDriverLiveGps((prev) => ({
      ...prev,
      lat: position.lat,
      lng: position.lng,
      speedKmh: position.speedKmh === null ? 0 : Math.round(position.speedKmh),
      updatedAt: new Date(position.updatedAt).toLocaleTimeString('vi-VN'),
    }));
  };

  const handleAdvanceDriverStage = () => {
    if (tripStatus === 'COMPLETED' || tripStatus === 'CANCELLED') return;

    const nextUnpicked = pickupPoints.find((p) => !p.pickedUp);
    if (nextUnpicked) {
      setPickupPoints((prev) =>
        prev.map((item) => (item.id === nextUnpicked.id ? { ...item, pickedUp: true } : item))
      );
      setDriverLiveGps((prev) => ({
        ...prev,
        lat: nextUnpicked.lat,
        lng: nextUnpicked.lng,
        updatedAt: new Date().toLocaleTimeString('vi-VN'),
      }));
      notify(`Đã xác nhận đón khách tại ${nextUnpicked.name.split(',')[0]}!`);
      return;
    }
    if (tripStatus === 'CONFIRMED') {
      setTripArrivedAtDestination(false);
      setTripStatus('IN_PROGRESS');
      notify('Đã đón đủ khách! Chuyển sang trạng thái Đang di chuyển tới điểm đến.');
      return;
    }
    if (tripStatus !== 'IN_PROGRESS') return;

    if (!tripArrivedAtDestination) {
      setDriverLiveGps((prev) => ({
        ...prev,
        lat: tripForm.destination.lat,
        lng: tripForm.destination.lng,
        progress: 1,
        speedKmh: 0,
        updatedAt: new Date().toLocaleTimeString('vi-VN'),
      }));
      setIsSimulatingGps(false);
      setTripArrivedAtDestination(true);
      notify(`Xe đã tới điểm đích: ${tripForm.destination.shortName}. Tài xế xác nhận kết thúc để khách đánh giá.`);
      return;
    }

    setTripStatus('COMPLETED');
    setActiveAppRole('CUSTOMER');
    setBottomTab('HOME');
    setTripReview({ partnerStars: 0, driverStars: 0, comment: '', submitted: false });
  };

  // Quản lý Đội xe đa dạng của Nhà xe
  const [partnerDrivers, setPartnerDrivers] = useState(
    PARTNER_DRIVERS_SEED.map((driver) => ({ ...driver, licensePhoto: '' }))
  );
  const [partnerFleet, setPartnerFleet] = useState(
    INITIAL_PARTNER_FLEET.map((v) => {
      const drv = PARTNER_DRIVERS_SEED.find((d) => d.name === v.driverAssigned);
      return { ...v, driverId: drv ? drv.id : '', docs: FLEET_DOCS_BY_ID[v.id] || FLEET_DOCS_DEFAULT };
    })
  );
  const [garageView, setGarageView] = useState('VEHICLES'); // VEHICLES | DRIVERS | CALENDAR
  const [vehicleSheet, setVehicleSheet] = useState(null); // { mode: 'ADD' | 'EDIT', draft }
  const [driverSheet, setDriverSheet] = useState(null); // { mode, draft }
  const [sheetError, setSheetError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null); // { kind: 'VEH' | 'DRV', id }
  const [fleetCalStart, setFleetCalStart] = useState('2026-11-26');

  // Địa điểm đối tác, điểm ghé, chỉ đường
  const [places, setPlaces] = useState(SEED_PLACES);
  const [placeVisits, setPlaceVisits] = useState([]);
  const [placeDetailId, setPlaceDetailId] = useState(null);
  const [navStopId, setNavStopId] = useState(null);

  // Đăng nhập sinh trắc học / lưu tài khoản
  const [savedAccount, setSavedAccount] = useState(() => loadSavedAccount());
  const [faceScan, setFaceScan] = useState(null); // { purpose: 'LOGIN' | 'ENROLL', user? }
  const [biometricOffer, setBiometricOffer] = useState(null);

  useEffect(() => {
    persistDemoSession(currentUser, activeAppRole);
  }, [currentUser, activeAppRole]);

  useEffect(() => {
    if (activeAppRole !== 'PARTNER' && bottomTab === 'FLEET') setBottomTab('HOME');
  }, [activeAppRole, bottomTab]);
  const [selectedFleetVehicleId, setSelectedFleetVehicleId] = useState('veh-29-1');
  const [showAddVehicleModal, setShowAddVehicleModal] = useState(false);
  const [newVehicleForm, setNewVehicleForm] = useState({
    seats: 29,
    brandModel: '',
    licensePlate: '',
    manufactureYear: '2025',
    driverAssigned: '',
  });

  // Form gửi báo giá phía Nhà xe
  const [partnerBidPrice, setPartnerBidPrice] = useState('4750000');
  const [partnerVehicleModel, setPartnerVehicleModel] = useState('Thaco Town TB85S (Bầu hơi)');
  const [partnerLicensePlate, setPartnerLicensePlate] = useState('30K-991.68');
  const [partnerManufactureYear, setPartnerManufactureYear] = useState('2025');
  const [partnerLivePhotoUrl, setPartnerLivePhotoUrl] = useState(
    'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80'
  );
  const [partnerExteriorPhotoUrl, setPartnerExteriorPhotoUrl] = useState(
    'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80'
  );
  const [partnerInteriorPhotoUrl, setPartnerInteriorPhotoUrl] = useState(
    'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80'
  );
  const [partnerBidNote, setPartnerBidNote] = useState('Cam kết đúng biển số, đúng đời xe và hình ảnh thực tế.');

  // Điểm phát sinh dọc đường
  const [inTripAddons, setInTripAddons] = useState([]);
  const [showAddonSheet, setShowAddonSheet] = useState(false);
  const [addonName, setAddonName] = useState(NEARBY_ADDON_SUGGESTIONS[0].name);
  const [addonDetourKm, setAddonDetourKm] = useState(NEARBY_ADDON_SUGGESTIONS[0].detourKm);
  const [addonWaitHours, setAddonWaitHours] = useState(NEARBY_ADDON_SUGGESTIONS[0].defaultHours);
  const [addonLocation, setAddonLocation] = useState<SelectedMapLocation | null>(null);
  const [addonLocationResults, setAddonLocationResults] = useState<LocationSearchResult[]>([]);
  const [addonLocationError, setAddonLocationError] = useState('');
  const [isSearchingAddonLocation, setIsSearchingAddonLocation] = useState(false);
  const addonLocationSearchControllerRef = React.useRef<AbortController | null>(null);
  const addonRoutePlanControllerRef = React.useRef<AbortController | null>(null);
  const [addonRouteOrder, setAddonRouteOrder] = useState(0);
  const [addonRouteError, setAddonRouteError] = useState('');
  const [isCalculatingAddonRoute, setIsCalculatingAddonRoute] = useState(false);
  const [destinationLocationResults, setDestinationLocationResults] = useState<LocationSearchResult[]>([]);
  const [destinationLocationError, setDestinationLocationError] = useState('');
  const [isSearchingDestinationLocation, setIsSearchingDestinationLocation] = useState(false);
  const destinationLocationSearchControllerRef = React.useRef<AbortController | null>(null);
  const [showRoutePreview, setShowRoutePreview] = useState(false);

  const buildNotif = (title, desc, type) => ({
    id: `nt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    title,
    desc,
    time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    unread: true,
    type,
  });
  const pushCustomerNotif = (title, desc, type = 'TRIP') =>
    setNotifications((prev) => [buildNotif(title, desc, type), ...prev.slice(0, 14)]);
  const pushPartnerNotif = (title, desc, type = 'TRIP') =>
    setPartnerNotifications((prev) => [buildNotif(title, desc, type), ...prev.slice(0, 14)]);

  // Thông báo nhanh chỉ ghi vào hộp thư của vai trò đang dùng
  const notify = (msg) => {
    setToastMsg(msg);
    if (activeAppRole === 'PARTNER') pushPartnerNotif('Cập nhật chuyến • Nhà xe', msg);
    else pushCustomerNotif('Cập nhật chuyến đi • TRAVEL CAR', msg);
  };

  const activeNotifications = activeAppRole === 'PARTNER' ? partnerNotifications : notifications;
  const setActiveNotifications = activeAppRole === 'PARTNER' ? setPartnerNotifications : setNotifications;
  const unreadNotifCount = activeNotifications.filter((n) => n.unread).length;

  useEffect(() => {
    if (!toastMsg) return undefined;
    const t = setTimeout(() => setToastMsg(''), 4200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // ===== ĐĂNG NHẬP / ĐĂNG KÝ (SĐT OTP, EMAIL, GOOGLE, APPLE) =====
  const normalizePhone = (raw) => raw.replace(/[\s.\-]/g, '').replace(/^\+84/, '0');
  const isValidVnPhone = (p) => /^0(3|5|7|8|9)\d{8}$/.test(p);
  const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

  const handleSendOtp = () => {
    if (authMethod === 'PHONE') {
      const phone = normalizePhone(authPhone);
      if (!isValidVnPhone(phone)) {
        setAuthError('Số điện thoại chưa đúng định dạng (VD: 0912 345 678).');
        return;
      }
    } else {
      if (!isValidEmail(authEmail)) {
        setAuthError('Địa chỉ Email chưa đúng định dạng (VD: tenban@gmail.com).');
        return;
      }
      if (authPassword.trim().length < 6) {
        setAuthError('Mật khẩu cần tối thiểu 6 ký tự.');
        return;
      }
    }

    if (authMode === 'REGISTER') {
      if (!authName.trim()) {
        setAuthError('Vui lòng nhập họ tên.');
        return;
      }
      if (authRole === 'PARTNER' || authRole === 'PLACE') {
        if (!authCompany.trim()) {
          setAuthError(authRole === 'PLACE' ? 'Vui lòng nhập tên địa điểm / đơn vị kinh doanh.' : 'Nhà xe cần nhập tên đơn vị vận tải.');
          return;
        }
        if (authRole === 'PARTNER' && !/^(\d{10}|\d{13})$/.test(authTaxCode.replace(/[\s-]/g, ''))) {
          setAuthError('Mã số thuế phải gồm 10 hoặc 13 chữ số.');
          return;
        }
      }
      if (!authAgree) {
        setAuthError('Bạn cần đồng ý Điều khoản & Chính sách sàn để tiếp tục.');
        return;
      }
    }
    setAuthError('');
    if (authMethod === 'EMAIL') {
      const displayName = authName.trim() || authEmail.split('@')[0];
      finishLogin({
        name: displayName,
        phone: normalizePhone(authPhone) || '0901222333',
        email: authEmail.trim(),
        provider: 'Email',
        role: authRole,
        companyName: authRole === 'PARTNER' ? authCompany.trim() || 'Nhà xe Hưng Thịnh Limousine' : authRole === 'PLACE' ? authCompany.trim() : '',
        taxCode: authRole === 'PARTNER' ? authTaxCode.trim() : '',
        isDemo: false,
      });
      return;
    }
    setAuthOtp('');
    setAuthOtpSent(true);
  };

  const handleSocialAuth = (provider) => {
    if (authMode === 'REGISTER' && !authAgree) {
      setAuthError(`Vui lòng tích đồng ý Điều khoản & Chính sách sàn trước khi đăng ký bằng ${provider}.`);
      return;
    }
    const isGoogle = provider === 'Google';
    const userPayload = {
      name: authName.trim() || (isGoogle ? 'Nguyễn Văn Minh (Google)' : 'Minh Nguyễn (Apple ID)'),
      phone: '0901222333',
      email: isGoogle ? 'minh.nguyen@gmail.com' : 'minh.apple@icloud.com',
      provider,
      role: authRole,
      companyName: authRole === 'PARTNER' ? authCompany.trim() || 'Nhà xe Hưng Thịnh Limousine' : authRole === 'PLACE' ? authCompany.trim() : '',
      taxCode: authRole === 'PARTNER' ? authTaxCode.trim() : '',
      isDemo: false,
    };
    setSecurityState((prev) => ({
      ...prev,
      googleLinked: isGoogle ? true : prev.googleLinked,
      appleLinked: !isGoogle ? true : prev.appleLinked,
    }));
    finishLogin(userPayload);
  };

  const finishLogin = (user) => {
    if (!user.isDemo && !savedAccount && user.provider !== 'Face ID' && user.provider !== 'Quét mặt') {
      setBiometricOffer(user);
    }
    setCurrentUser(user);
    setActiveAppRole(user.role);
    setCustomerProfileForm((prev) => ({
      ...prev,
      fullName: user.name || prev.fullName,
      phone: user.phone || prev.phone,
      email: user.email || prev.email,
    }));
    setAuthOtpSent(false);
    setAuthOtp('');
    setAuthError('');
    notify(`Xin chào ${user.name}${user.provider ? ` (${user.provider})` : ''}!`);
  };

  const handleVerifyOtp = () => {
    if (authOtp.trim() !== '123456') {
      setAuthError('Mã OTP không đúng. (Demo: nhập 123456)');
      return;
    }
    const phone = normalizePhone(authPhone);
    finishLogin({
      name: authName.trim() || (authRole === 'PARTNER' ? 'Đối tác nhà xe' : authRole === 'PLACE' ? 'Đối tác địa điểm' : 'Khách hàng'),
      phone,
      email: authEmail.trim() || 'khachhang@travelcar.vn',
      provider: 'SĐT OTP',
      role: authRole,
      companyName: authRole === 'PARTNER' ? authCompany.trim() || 'Nhà xe Hưng Thịnh Limousine' : authRole === 'PLACE' ? authCompany.trim() : '',
      taxCode: authRole === 'PARTNER' ? authTaxCode.trim() : '',
      isDemo: false,
    });
  };

  const handleQuickDemo = (role) => {
    finishLogin({
      name: role === 'PARTNER' ? 'Lê Hoàng Nam (Demo)' : role === 'PLACE' ? 'Chủ nhà hàng (Demo)' : 'Anh Minh (Demo)',
      phone: role === 'PARTNER' ? '0904889991' : role === 'PLACE' ? '0911000001' : '0901222333',
      email: role === 'PARTNER' ? 'hungthinh.bus@gmail.com' : role === 'PLACE' ? 'nhahang.demo@gmail.com' : 'minh.nguyen@gmail.com',
      provider: 'Demo',
      role,
      companyName: role === 'PARTNER' ? 'Nhà xe Hưng Thịnh Limousine' : role === 'PLACE' ? 'Nhà hàng Đặc sản Dê Núi' : '',
      taxCode: '',
      isDemo: true,
    });
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setAuthOtpSent(false);
    setAuthOtp('');
    setAuthError('');
    setAuthAgree(false);
    setProfileSection('OVERVIEW');
  };

  const dateRangeList = useMemo(() => {
    const start = new Date(`${tripForm.startDate}T00:00:00`);
    const end = new Date(`${tripForm.endDate}T00:00:00`);
    const list = [];
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return ['2026-11-26'];
    const cur = new Date(start);
    let safety = 0;
    while (cur <= end && safety < 30) {
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, '0');
      const d = String(cur.getDate()).padStart(2, '0');
      list.push(`${y}-${m}-${d}`);
      cur.setDate(cur.getDate() + 1);
      safety += 1;
    }
    return list.length > 0 ? list : [tripForm.startDate];
  }, [tripForm.startDate, tripForm.endDate]);

  const rentalDaysCount = dateRangeList.length;
  const isLateDropoff = tripForm.dropoffTime > DROPOFF_LIMIT;
  const billableDateList = useMemo(
    () =>
      isLateDropoff
        ? [...dateRangeList, addDaysToDateStr(dateRangeList[dateRangeList.length - 1], 1)]
        : dateRangeList,
    [dateRangeList, isLateDropoff]
  );
  const billableDays = billableDateList.length;
  const sameDayTimeError =
    tripForm.startDate === tripForm.endDate && tripForm.dropoffTime <= tripForm.pickupTime;

  const autoRadar = useMemo(() => {
    const zone = tripForm.destination.weatherZone || 'CLEAR';
    if (zone === 'STORM_LANDSLIDE') {
      return {
        level: 'DANGER',
        radiusKm: 64,
        etaMinutes: 55,
        title: 'BÁO ĐỘNG ĐỎ (Cách GPS xe 64km • ~55 phút): Mưa lớn 48mm/h & Nguy cơ sạt lở đèo',
        detail:
          'Radar quét bán kính 50–80km phát hiện vùng mây đối lưu mạnh và sạt lở taluy dương tại khu vực đèo dốc phía trước.',
        safeShelter: 'Trạm dừng nghỉ Cao tốc Nội Bài - Lào Cai Km57 (Cách 12km)',
        allowFreeCancel: true,
      };
    }
    if (zone === 'RAIN_FOG') {
      return {
        level: 'WARNING',
        radiusKm: 58,
        etaMinutes: 48,
        title: 'CẢNH BÁO VÀNG (Cách GPS xe 58km • ~48 phút): Mưa rào & Sương mù tầm nhìn < 80m',
        detail:
          'Radar bán kính 50–80km ghi nhận mưa rào kèm sương mù ven biển. Khuyến nghị tài xế bật đèn sương mù và giảm tốc.',
        safeShelter: 'Trạm dừng nghỉ V52 Cao tốc Hà Nội - Hải Phòng',
        allowFreeCancel: false,
      };
    }
    return {
      level: 'SAFE',
      radiusKm: 75,
      etaMinutes: 0,
      title: 'Radar GPS 50–80km: Thời tiết quang đãng, lộ trình thông suốt',
      detail:
        'Không phát hiện bão lũ, ngập úng hay điểm sạt lở trong bán kính 80km phía trước tọa độ GPS tài xế.',
      safeShelter: 'Toàn tuyến hoạt động bình thường',
      allowFreeCancel: false,
    };
  }, [tripForm.destination]);

  const narrowAlleyAlert = useMemo(() => {
    const spec = VEHICLE_SPECS[tripForm.seats];
    const roadW = tripForm.destination.roadWidthM || 8;
    const minRequiredW = spec.widthM + 0.8;
    return {
      isNarrow: roadW < minRequiredW,
      roadWidthM: roadW,
      vehicleWidthM: spec.widthM,
      safeParkingNote: tripForm.destination.safeParkingNote,
    };
  }, [tripForm.seats, tripForm.destination]);

  const pricingBounds = useMemo(() => {
    const spec = VEHICLE_SPECS[tripForm.seats];
    const baseKm = tripForm.destination.distanceFromHanoi || 120;
    const extraPickupKm = (pickupPoints.length - 1) * 7;
    const rawKm =
      tripForm.tripMode === 'ROUND_TRIP' ? baseKm * 2 + extraPickupKm : baseKm * 1.6 + extraPickupKm;
    const totalKm = Math.round(rawKm);

    const fuelCost = (totalKm / 100) * spec.fuelPer100 * spec.fuelPrice;
    const driverCost = billableDays * spec.dailyWage;
    const depCost = totalKm * spec.depPerKm;
    const multiPickupFee = (pickupPoints.length - 1) * (tripForm.seats >= 29 ? 100000 : 50000);

    let sumMultiplier = 0;
    let hasMajorHoliday = false;
    const peakNotes = [];
    billableDateList.forEach((dStr) => {
      const holiday = HOLIDAY_EVENTS[dStr];
      const dayIdx = new Date(`${dStr}T00:00:00`).getDay();
      if (holiday) {
        sumMultiplier += holiday.multiplier;
        if (holiday.multiplier >= MAJOR_HOLIDAY_THRESHOLD) hasMajorHoliday = true;
        if (!peakNotes.includes(holiday.label)) peakNotes.push(holiday.label);
      } else if (dayIdx === 0 || dayIdx === 6) {
        sumMultiplier += 1.08;
      } else {
        sumMultiplier += 1.0;
      }
    });
    const avgSeasonMultiplier = sumMultiplier / billableDays;
    const terrainMult = tripForm.destination.terrain === 'MOUNTAIN' ? 1.15 : 1.0;
    const vatMult = tripForm.requireVat ? 1.08 : 1.0;

    const rawFloor =
      (fuelCost + driverCost + depCost + multiPickupFee) *
      avgSeasonMultiplier *
      terrainMult *
      vatMult;
    const floorPrice = Math.round(rawFloor / 10000) * 10000;
    const ceilingPrice = Math.round((floorPrice * 1.45) / 10000) * 10000;

    return {
      totalKm,
      floorPrice,
      ceilingPrice,
      multiPickupFee,
      peakNotes,
      hasMajorHoliday,
      depositRate: spec.depositRate + (hasMajorHoliday ? HOLIDAY_DEPOSIT_BOOST : 0),
    };
  }, [tripForm, pickupPoints, billableDateList, billableDays]);

  const filteredPickupSuggestions = useMemo(() => {
    const q = pickupSearchText.trim().toLowerCase();
    if (!q) return PLACE_SUGGESTIONS;
    return PLACE_SUGGESTIONS.filter((p) => p.name.toLowerCase().includes(q));
  }, [pickupSearchText]);

  const filteredDestSuggestions = useMemo(() => {
    const q = destSearchText.trim().toLowerCase();
    if (!q) return PLACE_SUGGESTIONS;
    return PLACE_SUGGESTIONS.filter((p) => p.name.toLowerCase().includes(q));
  }, [destSearchText]);

  const openLocationPicker = (
    target: 'MAIN_PICKUP' | 'DESTINATION' | 'EXTRA_PICKUP',
    title: string,
    location: SelectedMapLocation
  ) => {
    setLocationPicker({ target, title, initialLocation: location });
  };

  const handleSelectMapLocation = (location: SelectedMapLocation) => {
    if (!locationPicker) return;
    if (locationPicker.target === 'MAIN_PICKUP') {
      setPickupSearchText(location.name);
      setShowPickupDropdown(false);
      setPickupPoints((prev) =>
        prev.map((point, index) => (index === 0 ? { ...point, ...location } : point))
      );
      setShowRoutePreview(true);
    } else if (locationPicker.target === 'DESTINATION') {
      const destination = createDestinationFromLocation(location);
      setTripForm((prev) => ({ ...prev, destination }));
      setDestSearchText(destination.name);
      setShowDestDropdown(false);
      setShowRoutePreview(true);
    } else {
      setNewPickupAddress(location.name);
      setNewPickupCoordinates({ lat: location.lat, lng: location.lng });
    }
    setLocationPicker(null);
    notify(`Đã chọn ${location.name} trên OpenStreetMap.`);
  };

  const handleUseCurrentGps = (target) => {
    const currentGpsPlace = {
      name: 'Vị trí GPS hiện tại của tôi (Số 18 Ngõ 45 Trần Thái Tông, Cầu Giấy, Hà Nội)',
      lat: 21.0318,
      lng: 105.7891,
    };
    if (target === 'MAIN_PICKUP') {
      setPickupSearchText(currentGpsPlace.name);
      setShowPickupDropdown(false);
      setPickupPoints((prev) =>
        prev.map((item, idx) =>
          idx === 0
            ? { ...item, name: currentGpsPlace.name, lat: currentGpsPlace.lat, lng: currentGpsPlace.lng }
            : item
        )
      );
      notify('Đã cập nhật tọa độ GPS hiện tại làm điểm đón chính!');
    } else {
      setNewPickupAddress(currentGpsPlace.name);
      setNewPickupCoordinates({ lat: currentGpsPlace.lat, lng: currentGpsPlace.lng });
      notify('Đã lấy tọa độ GPS hiện tại vào ô điểm đón thành viên!');
    }
  };

  const handleCalendarDayClick = (clickedDateStr) => {
    if (!selectingEndDate || clickedDateStr < tripForm.startDate) {
      setTripForm((prev) => ({ ...prev, startDate: clickedDateStr, endDate: clickedDateStr }));
      setSelectingEndDate(true);
    } else {
      setTripForm((prev) => ({ ...prev, endDate: clickedDateStr }));
      setSelectingEndDate(false);
    }
  };

  const handleAddPickupMember = () => {
    if (!newPickupAddress.trim()) {
      notify('Vui lòng nhập địa chỉ hoặc dán link vị trí của thành viên!');
      return;
    }
    if (pickupPoints.length >= 5) {
      notify('Hệ thống hỗ trợ tối đa 5 điểm đón lúc khởi hành.');
      return;
    }
    const nextIdx = pickupPoints.length;
    const eta = addMinutesToTime(tripForm.pickupTime, nextIdx * 20);

    setPickupPoints((prev) => [
      ...prev,
      {
        id: `pk-${Date.now()}`,
        name: newPickupAddress.trim(),
        lat: newPickupCoordinates?.lat ?? 21.0 + nextIdx * 0.015,
        lng: newPickupCoordinates?.lng ?? 105.82 + nextIdx * 0.015,
        contactName: newPickupContact.trim() || `Thành viên #${nextIdx + 1}`,
        contactPhone: '0989.111.222',
        passengers: Number(newPickupPax) || 2,
        eta,
        pickedUp: false,
      },
    ]);
    setNewPickupAddress('');
    setNewPickupCoordinates(null);
    setNewPickupContact('');
    setShowAddPickupForm(false);
    notify('Đã thêm điểm đón thành viên & tự động tính phụ phí đón nhiều điểm!');
  };

  const handlePickupTimeChange = (val) => {
    setTripForm((prev) => ({ ...prev, pickupTime: val }));
    setPickupPoints((prev) => prev.map((pt, idx) => ({ ...pt, eta: addMinutesToTime(val, idx * 20) })));
  };

  const handleOptimizePickupOrder = () => {
    if (pickupPoints.length <= 1) return;
    const sorted = [...pickupPoints].sort((a, b) => b.lat - a.lat);
    const updated = sorted.map((pt, idx) => ({ ...pt, eta: addMinutesToTime(tripForm.pickupTime, idx * 20) }));
    setPickupPoints(updated);
    notify('Hệ thống đã tối ưu thứ tự đón thuận chiều ra cao tốc & cập nhật giờ đón từng điểm!');
  };

  const applyDestinationLocation = (location: SelectedMapLocation) => {
    const resolvedPlace = createDestinationFromLocation(location);
    setTripForm((prev) => ({
      ...prev,
      destination: resolvedPlace,
      zaloLinkInput: '',
    }));
    setDestSearchText(resolvedPlace.name);
    setShowDestDropdown(false);
    setDestinationLocationResults([]);
    setDestinationLocationError('');
    setShowRoutePreview(true);
    notify(`Đã thêm ${resolvedPlace.name} vào lộ trình và bản đồ.`);
  };

  const handleDestinationLocationInputChange = (value: string) => {
    setTripForm((prev) => ({ ...prev, zaloLinkInput: value }));
    setDestinationLocationResults([]);
    setDestinationLocationError('');
    destinationLocationSearchControllerRef.current?.abort();
    setIsSearchingDestinationLocation(false);
  };

  const handleParseZaloLink = async () => {
    const raw = tripForm.zaloLinkInput.trim();
    if (!raw) {
      setDestinationLocationError('Nhập địa chỉ, tọa độ hoặc link Google Maps có tọa độ.');
      return;
    }
    const coordinates = parseMapsLink(raw);
    if (coordinates) {
      applyDestinationLocation({
        name: `Tọa độ ${coordinates.lat.toFixed(6)}, ${coordinates.lng.toFixed(6)}`,
        ...coordinates,
      });
      return;
    }
    if (/(?:maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(raw)) {
      setDestinationLocationError('Link rút gọn chưa chứa vị trí đọc được. Hãy mở link trên Google Maps rồi sao chép địa chỉ hoặc tọa độ.');
      return;
    }

    destinationLocationSearchControllerRef.current?.abort();
    const controller = new AbortController();
    destinationLocationSearchControllerRef.current = controller;
    setIsSearchingDestinationLocation(true);
    setDestinationLocationError('');
    setDestinationLocationResults([]);
    try {
      const results = await searchOpenStreetMapAddress(raw, controller.signal);
      if (controller.signal.aborted) return;
      setDestinationLocationResults(results);
      if (!results.length) setDestinationLocationError('Không tìm thấy địa chỉ. Thử thêm phường, quận hoặc tỉnh.');
    } catch (error) {
      if (!controller.signal.aborted) {
        setDestinationLocationError(error instanceof Error ? error.message : 'Không thể tìm địa chỉ lúc này.');
      }
    } finally {
      if (!controller.signal.aborted) setIsSearchingDestinationLocation(false);
    }
  };

  const handleSelectDestinationResult = (result: LocationSearchResult) => {
    const lat = Number(result.lat);
    const lng = Number(result.lon);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setDestinationLocationError('Địa chỉ trả về tọa độ không hợp lệ.');
      return;
    }
    applyDestinationLocation({ name: result.display_name, lat, lng });
  };

  const handleAddonNameChange = (value: string) => {
    setAddonName(value);
    setAddonLocation(null);
    setAddonLocationResults([]);
    setAddonLocationError('');
    setAddonRouteError('');
    setIsCalculatingAddonRoute(false);
    addonRoutePlanControllerRef.current?.abort();
    addonLocationSearchControllerRef.current?.abort();
    setIsSearchingAddonLocation(false);
  };

  const handleSearchAddonLocation = async () => {
    const query = addonName.trim();
    if (!query) {
      setAddonLocationError('Nhập địa chỉ hoặc dán tọa độ cần thêm vào hành trình.');
      return;
    }
    const coordinates = parseMapsLink(query);
    if (coordinates) {
      setAddonLocation({
        name: query,
        ...coordinates,
      });
      setAddonLocationResults([]);
      setAddonLocationError('');
      setAddonRouteError('');
      setShowRoutePreview(true);
      return;
    }
    if (/(?:maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(query)) {
      setAddonLocationError('Link rút gọn chưa chứa vị trí đọc được. Hãy mở link rồi sao chép địa chỉ hoặc tọa độ.');
      return;
    }

    addonLocationSearchControllerRef.current?.abort();
    const controller = new AbortController();
    addonLocationSearchControllerRef.current = controller;
    setIsSearchingAddonLocation(true);
    setAddonLocationError('');
    setAddonLocationResults([]);
    try {
      const results = await searchOpenStreetMapAddress(query, controller.signal);
      if (controller.signal.aborted) return;
      setAddonLocationResults(results);
      if (!results.length) setAddonLocationError('Không tìm thấy địa chỉ. Thử thêm phường, quận hoặc tỉnh.');
    } catch (error) {
      if (!controller.signal.aborted) {
        setAddonLocationError(error instanceof Error ? error.message : 'Không thể tìm địa chỉ lúc này.');
      }
    } finally {
      if (!controller.signal.aborted) setIsSearchingAddonLocation(false);
    }
  };

  const handleSelectAddonLocation = (result: LocationSearchResult) => {
    const lat = Number(result.lat);
    const lng = Number(result.lon);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setAddonLocationError('Địa chỉ trả về tọa độ không hợp lệ.');
      return;
    }
    const location = { name: result.display_name, lat, lng };
    setAddonLocation(location);
    setAddonName(location.name);
    setAddonLocationResults([]);
    setAddonLocationError('');
    setAddonRouteError('');
    setShowRoutePreview(true);
  };

  useEffect(() => {
    const matchingAvailable = partnerFleet.find(
      (v) => v.seats === tripForm.seats && isBiddable(v)
    );
    const fallbackMatching = partnerFleet.find((v) => v.seats === tripForm.seats);
    const targetVeh = matchingAvailable || fallbackMatching;
    if (targetVeh) {
      setSelectedFleetVehicleId(targetVeh.id);
      setPartnerVehicleModel(targetVeh.brandModel);
      setPartnerLicensePlate(targetVeh.licensePlate);
      setPartnerManufactureYear(String(targetVeh.manufactureYear));
      setPartnerLivePhotoUrl(targetVeh.livePhoto);
      setPartnerExteriorPhotoUrl(targetVeh.exteriorPhoto);
      setPartnerInteriorPhotoUrl(targetVeh.interiorPhoto);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripForm.seats]);

  const handleSelectVehicleFromGarage = (veh) => {
    if (!isBiddable(veh)) {
      notify(`Xe ${veh.brandModel} (${veh.licensePlate}) chưa thể đấu thầu: ${getLockReason(veh)}.`);
      return;
    }
    setSelectedFleetVehicleId(veh.id);
    setPartnerVehicleModel(veh.brandModel);
    setPartnerLicensePlate(veh.licensePlate);
    setPartnerManufactureYear(String(veh.manufactureYear));
    setPartnerLivePhotoUrl(veh.livePhoto);
    setPartnerExteriorPhotoUrl(veh.exteriorPhoto);
    setPartnerInteriorPhotoUrl(veh.interiorPhoto);
    notify(`Đã nạp hồ sơ đầu xe: ${veh.brandModel} • BS ${veh.licensePlate} (Đời ${veh.manufactureYear})`);
  };

  const handleAddVehicleToGarage = () => {
    if (!newVehicleForm.brandModel.trim() || !newVehicleForm.licensePlate.trim()) {
      notify('Vui lòng nhập đầy đủ Tên hãng/mẫu xe và Biển số xe!');
      return;
    }
    const created = {
      id: `veh-${Date.now()}`,
      seats: Number(newVehicleForm.seats),
      brandModel: newVehicleForm.brandModel.trim(),
      licensePlate: newVehicleForm.licensePlate.trim().toUpperCase(),
      manufactureYear: Number(newVehicleForm.manufactureYear) || 2025,
      status: 'AVAILABLE',
      driverId: '',
      driverAssigned: newVehicleForm.driverAssigned.trim() || 'Tài xế trực bãi',
      docs: FLEET_DOCS_DEFAULT,
      livePhoto: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80',
      exteriorPhoto: 'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&q=80',
      interiorPhoto: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80',
    };
    setPartnerFleet((prev) => [created, ...prev]);
    setNewVehicleForm({
      seats: tripForm.seats,
      brandModel: '',
      licensePlate: '',
      manufactureYear: '2025',
      driverAssigned: '',
    });
    setShowAddVehicleModal(false);
    handleSelectVehicleFromGarage(created);
  };

  // ===== GARA & TÀI XẾ =====
  const openVehicleSheet = (mode, veh = null) => {
    setSheetError('');
    setVehicleSheet({
      mode,
      draft: veh
        ? {
            id: veh.id,
            seats: veh.seats,
            brandModel: veh.brandModel,
            licensePlate: veh.licensePlate,
            manufactureYear: String(veh.manufactureYear),
            driverId: veh.driverId || '',
            inspectionExpiry: (veh.docs && veh.docs.inspectionExpiry) || '',
            insuranceExpiry: (veh.docs && veh.docs.insuranceExpiry) || '',
            permitExpiry: (veh.docs && veh.docs.permitExpiry) || '',
            livePhoto: veh.livePhoto || '',
            exteriorPhoto: veh.exteriorPhoto || '',
            interiorPhoto: veh.interiorPhoto || '',
          }
        : {
            id: '',
            seats: tripForm.seats,
            brandModel: '',
            licensePlate: '',
            manufactureYear: '2025',
            driverId: '',
            inspectionExpiry: '',
            insuranceExpiry: '',
            permitExpiry: '',
            livePhoto: '',
            exteriorPhoto: '',
            interiorPhoto: '',
          },
    });
  };

  const setVehicleDraft = (patch) =>
    setVehicleSheet((prev) => ({ ...prev, draft: { ...prev.draft, ...patch } }));

  const handleVehiclePhotoUpload = async (field, file) => {
    if (!file) return;
    setSheetError('');
    try {
      const photo = await compressVehiclePhoto(file);
      setVehicleDraft({ [field]: photo });
    } catch (error) {
      setSheetError(error instanceof Error ? error.message : 'Không thể tải ảnh lên.');
    }
  };

  const handleDriverLicensePhotoUpload = async (file) => {
    if (!file) return;
    setSheetError('');
    try {
      const photo = await compressVehiclePhoto(file);
      setDriverDraft({ licensePhoto: photo });
    } catch (error) {
      setSheetError(error instanceof Error ? error.message : 'Không thể tải ảnh bằng lái lên.');
    }
  };

  const handleSaveVehicle = () => {
    const d = vehicleSheet.draft;
    const plate = d.licensePlate.trim().toUpperCase();
    const year = Number(d.manufactureYear);
    const seats = Number(d.seats);
    const fail = (msg) => setSheetError(msg);
    if (!d.brandModel.trim()) return fail('Vui lòng nhập hãng & mẫu xe.');
    if (plate.length < 7) return fail('Biển số chưa đúng (VD: 29B-789.10).');
    if (!year || year < 2015 || year > 2027) return fail('Đời xe không hợp lệ (2015–2027).');
    if (!d.inspectionExpiry || !d.insuranceExpiry || !d.permitExpiry) {
      return fail('Cần khai báo đủ hạn Đăng kiểm, Bảo hiểm và Phù hiệu.');
    }
    if (partnerFleet.some((v) => v.id !== d.id && v.licensePlate.replace(/\s/g, '').toUpperCase() === plate.replace(/\s/g, ''))) {
      return fail('Biển số này đã có trong gara.');
    }
    const drv = partnerDrivers.find((x) => x.id === d.driverId);
    if (!drv) return fail('Vui lòng chọn tài xế phụ trách xe.');
    if (daysUntil(drv.licenseExpiry) < 0) return fail(`Bằng lái của ${drv.name} đã hết hạn.`);
    if (!licenseCovers(drv.licenseClass, seats)) {
      return fail(`Xe ${seats} chỗ cần bằng hạng ${requiredLicenseClass(seats)} trở lên (${drv.name} đang có hạng ${drv.licenseClass}).`);
    }
    const assignedVehicles = partnerFleet.filter((v) => v.driverId === drv.id && v.id !== d.id);
    if (assignedVehicles.length >= 3) return fail(`${drv.name} đã được gán tối đa 3 xe.`);

    const docs = { inspectionExpiry: d.inspectionExpiry, insuranceExpiry: d.insuranceExpiry, permitExpiry: d.permitExpiry };
    if (vehicleSheet.mode === 'EDIT') {
      setPartnerFleet((prev) =>
        prev.map((v) =>
          v.id === d.id
            ? {
                ...v,
                seats,
                brandModel: d.brandModel.trim(),
                licensePlate: plate,
                manufactureYear: year,
                driverId: drv.id,
                driverAssigned: drv.name,
                docs,
                livePhoto: d.livePhoto,
                exteriorPhoto: d.exteriorPhoto,
                interiorPhoto: d.interiorPhoto,
              }
            : v
        )
      );
      if (d.id === selectedFleetVehicleId) {
        setPartnerVehicleModel(d.brandModel.trim());
        setPartnerLicensePlate(plate);
        setPartnerManufactureYear(String(year));
        setPartnerLivePhotoUrl(d.livePhoto);
        setPartnerExteriorPhotoUrl(d.exteriorPhoto);
        setPartnerInteriorPhotoUrl(d.interiorPhoto);
      }
    } else {
      setPartnerFleet((prev) => [
        {
          id: `veh-${Date.now()}`,
          seats,
          brandModel: d.brandModel.trim(),
          licensePlate: plate,
          manufactureYear: year,
          status: 'AVAILABLE',
          driverId: drv.id,
          driverAssigned: drv.name,
          docs,
          livePhoto: d.livePhoto,
          exteriorPhoto: d.exteriorPhoto,
          interiorPhoto: d.interiorPhoto,
        },
        ...prev,
      ]);
    }
    setVehicleSheet(null);
    notify(vehicleSheet.mode === 'EDIT' ? `Đã cập nhật xe ${plate}.` : `Đã thêm xe ${plate} vào gara.`);
    return undefined;
  };

  const handleToggleMaintenance = (veh) => {
    if (veh.status === 'ON_TRIP') {
      notify('Xe đang chạy tour, chưa thể chuyển sang bảo dưỡng.');
      return;
    }
    if (wonBooking && veh.licensePlate === wonBooking.plate) {
      notify(`Xe đang giữ chuyến ${wonBooking.code}, không thể chuyển sang bảo dưỡng.`);
      return;
    }
    const next = veh.status === 'MAINTENANCE' ? 'AVAILABLE' : 'MAINTENANCE';
    setPartnerFleet((prev) => prev.map((v) => (v.id === veh.id ? { ...v, status: next } : v)));
    notify(next === 'MAINTENANCE' ? `Xe ${veh.licensePlate} chuyển sang Bảo dưỡng (không nhận chuyến).` : `Xe ${veh.licensePlate} đã mở lại.`);
  };

  const handleDeleteVehicle = (veh) => {
    if (veh.status === 'ON_TRIP' || (wonBooking && veh.licensePlate === wonBooking.plate)) {
      notify('Xe đang chạy hoặc đang giữ chuyến, không thể xóa.');
      setConfirmDelete(null);
      return;
    }
    setPartnerFleet((prev) => prev.filter((v) => v.id !== veh.id));
    if (selectedFleetVehicleId === veh.id) setSelectedFleetVehicleId('');
    setConfirmDelete(null);
    notify(`Đã xóa xe ${veh.licensePlate} khỏi gara.`);
  };

  const openDriverSheet = (mode, drv = null) => {
    setSheetError('');
    setDriverSheet({
      mode,
      draft: drv
        ? { ...drv }
        : { id: '', name: '', phone: '', licenseClass: 'D1', licenseExpiry: '' },
    });
  };

  const setDriverDraft = (patch) => setDriverSheet((prev) => ({ ...prev, draft: { ...prev.draft, ...patch } }));

  const handleSaveDriver = () => {
    const d = driverSheet.draft;
    const phone = normalizePhone(d.phone);
    if (!d.name.trim()) {
      setSheetError('Vui lòng nhập họ tên tài xế.');
      return;
    }
    if (!isValidVnPhone(phone)) {
      setSheetError('Số điện thoại chưa đúng định dạng.');
      return;
    }
    if (!d.licenseExpiry) {
      setSheetError('Vui lòng nhập hạn bằng lái.');
      return;
    }
    if (partnerDrivers.some((x) => x.id !== d.id && x.phone === phone)) {
      setSheetError('Số điện thoại này đã có trong danh sách tài xế.');
      return;
    }
    if (driverSheet.mode === 'EDIT') {
      setPartnerDrivers((prev) => prev.map((x) => (x.id === d.id ? { ...x, name: d.name.trim(), phone, licenseClass: d.licenseClass, licenseExpiry: d.licenseExpiry, licensePhoto: d.licensePhoto || '' } : x)));
      setPartnerFleet((prev) => prev.map((v) => (v.driverId === d.id ? { ...v, driverAssigned: d.name.trim() } : v)));
    } else {
      setPartnerDrivers((prev) => [
        { id: `drv-${Date.now()}`, name: d.name.trim(), phone, licenseClass: d.licenseClass, licenseExpiry: d.licenseExpiry, licensePhoto: d.licensePhoto || '' },
        ...prev,
      ]);
    }
    setDriverSheet(null);
    notify(driverSheet.mode === 'EDIT' ? 'Đã cập nhật tài xế.' : `Đã thêm tài xế ${d.name.trim()}.`);
  };

  const handleDeleteDriver = (drv) => {
    const assigned = partnerFleet.filter((v) => v.driverId === drv.id);
    if (assigned.length) {
      notify(`${drv.name} đang lái ${assigned.map((v) => v.licensePlate).join(', ')}. Hãy đổi tài xế ở các xe đó trước khi xóa.`);
      setConfirmDelete(null);
      return;
    }
    setPartnerDrivers((prev) => prev.filter((x) => x.id !== drv.id));
    setConfirmDelete(null);
    notify(`Đã xóa tài xế ${drv.name}.`);
  };

  // ===== ĐỊA ĐIỂM ĐỐI TÁC: KHÁCH THÊM ĐIỂM GHÉ, TÀI XẾ XÁC NHẬN & CHỈ ĐƯỜNG =====
  const handleAddPlaceToTrip = async (place) => {
    if (inTripAddons.some((a) => a.placeId === place.id)) {
      notify('Địa điểm này đã có trong hành trình.');
      return;
    }
    let routePlan;
    try {
      routePlan = await calculateAddonInsertionPlan(addonRouteBase, place);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Không thể tính độ lệch tuyến cho địa điểm này.');
      return;
    }
    const spec = VEHICLE_SPECS[tripForm.seats];
    const paxCount = pickupPoints.reduce((sum, p) => sum + (Number(p.passengers) || 0), 0) || 1;
    const fee = Math.round(routePlan.detourKm * spec.addonKm + place.stopHours * spec.addonHr);
    const estSpend = place.avgSpend * paxCount;
    const commission = Math.round((estSpend * place.commissionPct) / 100);
    const driverShare = Math.round((commission * DRIVER_SHARE_OF_COMMISSION_PCT) / 100);
    setInTripAddons((prev) => [
      ...prev,
      {
        id: `addon-${Date.now()}`,
        name: place.name,
        lat: place.lat,
        lng: place.lng,
        detourKm: routePlan.detourKm,
        routeOrder: routePlan.routeOrder,
        waitHours: place.stopHours,
        fee,
        status: 'PENDING_PARTNER',
        placeId: place.id,
        placeType: place.type,
        estSpend,
        commission,
        driverShare,
        navStatus: 'IDLE',
      },
    ]);
    setShowRoutePreview(true);
    setPlaceDetailId(null);
    notify(`Đã thêm ${place.name} vào hành trình, lệch tuyến ${routePlan.detourKm.toFixed(1)} km. Chờ tài xế xác nhận.`);
    pushPartnerNotif(
      'Khách muốn ghé địa điểm đối tác',
      `${place.name} (+${routePlan.detourKm.toFixed(1)}km, dừng ~${place.stopHours}h). Phụ phí ${formatVND(fee)} + hoa hồng chia cho tài xế dự kiến ~${formatVND(driverShare)}. Chấp nhận hoặc từ chối ở tab Chuyến.`,
      'ADDON'
    );
  };

  const handleCancelPlaceAddon = (addonId) => {
    const addon = inTripAddons.find((item) => item.id === addonId);
    if (!addon || !['PENDING_PARTNER', 'REJECTED'].includes(addon.status)) {
      notify('Điểm dừng đã được tài xế xác nhận nên không thể hủy tại đây.');
      return;
    }
    setInTripAddons((prev) => prev.filter((item) => item.id !== addonId));
    if (addon.status === 'PENDING_PARTNER') {
      pushPartnerNotif('Khách đã hủy yêu cầu thêm điểm', `${addon.name} không còn cần xác nhận.`, 'ADDON_CANCELLED');
    }
    setPlaceDetailId(null);
    notify(`Đã hủy thêm điểm ${addon.name} khỏi hành trình.`);
  };

  const handleRemovePlaceFromTrip = (place) => {
    const addon = inTripAddons.find((item) => item.placeId === place.id);
    if (addon) handleCancelPlaceAddon(addon.id);
  };

  const handleConfirmPlaceNav = (stop) => {
    setInTripAddons((prev) => prev.map((a) => (a.id === stop.id ? { ...a, navStatus: 'NAVIGATING' } : a)));
    setNavStopId(stop.id);
    notify(`Đã xác nhận đi tới ${stop.name}. Đang mở chỉ đường trên bản đồ của app.`);
  };

  const handleArrivedAtPlace = (stop) => {
    setInTripAddons((prev) => prev.map((a) => (a.id === stop.id ? { ...a, navStatus: 'ARRIVED' } : a)));
    setPlaceVisits((prev) => [
      ...prev,
      {
        id: `visit-${Date.now()}`,
        placeId: stop.placeId,
        name: stop.name,
        tripCode: tripForm.tripCode,
        estSpend: stop.estSpend || 0,
        commission: stop.commission || 0,
        driverShare: stop.driverShare || 0,
      },
    ]);
    setPlaces((prev) => prev.map((p) => (p.id === stop.placeId ? { ...p, visits: p.visits + 1 } : p)));
    setNavStopId(null);
    notify(`Đã đến ${stop.name}. Ghi nhận hoa hồng chia cho tài xế ~${formatVND(stop.driverShare || 0)}.`);
  };

  // ===== ĐĂNG NHẬP BẰNG FACE ID / LƯU TÀI KHOẢN =====
  const handleEnableBiometric = async (user) => {
    setBiometricOffer(null);
    const accountUser = { ...user, isDemo: false };
    if (passkeySupported()) {
      try {
        const credId = await registerPasskey(accountUser);
        const acc = { user: accountUser, method: 'PASSKEY', credId };
        persistSavedAccount(acc);
        setSavedAccount(acc);
        setSecurityState((p) => ({ ...p, biometricLogin: true }));
        notify('Đã bật đăng nhập bằng Face ID / vân tay và lưu tài khoản trên máy này.');
        return;
      } catch (e) {
        // thiết bị không hỗ trợ hoặc bị chặn -> chuyển sang quét mặt bằng camera
      }
    }
    setFaceScan({ purpose: 'ENROLL', user: accountUser });
  };

  const handleFaceScanSuccess = () => {
    const f = faceScan;
    setFaceScan(null);
    if (!f) return;
    if (f.purpose === 'ENROLL') {
      const acc = { user: f.user, method: 'CAMERA_DEMO' };
      persistSavedAccount(acc);
      setSavedAccount(acc);
      setSecurityState((p) => ({ ...p, biometricLogin: true }));
      notify('Đã lưu tài khoản & bật đăng nhập quét mặt (bản dùng thử).');
    } else if (savedAccount) {
      finishLogin({ ...savedAccount.user, provider: 'Quét mặt' });
    }
  };

  const handleBiometricLogin = async () => {
    if (!savedAccount) return;
    if (savedAccount.method === 'PASSKEY' && passkeySupported()) {
      try {
        await verifyPasskey(savedAccount.credId);
        finishLogin({ ...savedAccount.user, provider: 'Face ID' });
        return;
      } catch (e) {
        setAuthError('Không xác thực được Face ID. Hãy thử lại hoặc dùng mã OTP.');
        return;
      }
    }
    setFaceScan({ purpose: 'LOGIN' });
  };

  const handleToggleBiometricSetting = () => {
    if (securityState.biometricLogin) {
      removeSavedAccount();
      setSavedAccount(null);
      setSecurityState((p) => ({ ...p, biometricLogin: false }));
      notify('Đã tắt đăng nhập sinh trắc học và xóa tài khoản đã lưu.');
    } else if (currentUser) {
      handleEnableBiometric(currentUser);
    }
  };

  const visibleBids = broadcastAt ? bids : [];

  const availableBidModels = useMemo(() => {
    const models = Array.from(new Set(visibleBids.map((b) => b.vehicleModel)));
    return models;
  }, [visibleBids]);

  const filteredCustomerBids = useMemo(() => {
    const filtered =
      bidModelFilter === 'ALL' ? visibleBids : visibleBids.filter((b) => b.vehicleModel === bidModelFilter);
    return [...filtered].sort((a, b) => b.rating - a.rating || b.completedTrips - a.completedTrips);
  }, [visibleBids, bidModelFilter]);

  const handlePartnerSubmitBid = () => {
    const price = Number(partnerBidPrice);
    const cleanPlate = partnerLicensePlate.trim().toUpperCase();
    const yearNum = Number(partnerManufactureYear);
    const chosenVeh = partnerFleet.find((v) => v.id === selectedFleetVehicleId);

    if (!broadcastAt || tripStatus !== 'OPEN_FOR_BIDS') {
      notify('Hiện chưa có chuyến nào đang mở thầu.');
      return;
    }
    if (Date.now() - broadcastAt > 30 * 60 * 1000) {
      notify('Chuyến đã hết 30 phút nhận báo giá.');
      return;
    }
    if (!chosenVeh || !isBiddable(chosenVeh) || chosenVeh.seats !== tripForm.seats) {
      notify(`Vui lòng chọn 1 xe ${tripForm.seats} chỗ đang Sẵn sàng để đấu thầu.`);
      return;
    }

    if (!cleanPlate || cleanPlate.length < 7) {
      notify('BẮT BUỘC: Vui lòng nhập đầy đủ Biển số xe thực tế (VD: 30K-991.68)!');
      return;
    }
    if (!yearNum || yearNum < 2015 || yearNum > 2027) {
      notify('BẮT BUỘC: Vui lòng nhập đúng Đời xe sản xuất hợp lệ!');
      return;
    }
    if (!partnerLivePhotoUrl.trim() || !partnerExteriorPhotoUrl.trim() || !partnerInteriorPhotoUrl.trim()) {
      notify('BẮT BUỘC: Phải đính kèm đủ Ảnh xe chụp trực tiếp, Ảnh ngoại thất và Ảnh nội thất!');
      return;
    }
    if (price < pricingBounds.floorPrice) {
      notify(`Giá báo (${formatVND(price)}) thấp hơn Giá sàn (${formatVND(pricingBounds.floorPrice)})!`);
      return;
    }
    if (price > pricingBounds.ceilingPrice) {
      notify(`Giá báo (${formatVND(price)}) vượt Giá trần (${formatVND(pricingBounds.ceilingPrice)})!`);
      return;
    }

    const spec = VEHICLE_SPECS[tripForm.seats];
    const newBid = {
      id: `bid-${Date.now()}`,
      partnerName: currentUser?.companyName || 'Nhà xe Hưng Thịnh Limousine',
      rating: 5.0,
      completedTrips: 428,
      vehicleModel: partnerVehicleModel.trim() || `${spec.model} (${spec.name})`,
      manufactureYear: yearNum,
      licensePlateFull: cleanPlate,
      verifiedLivePhotoAt: 'Vừa chụp trực tiếp • Đã xác thực GPS',
      driverName: chosenVeh?.driverAssigned || 'Lê Hoàng Nam',
      driverPhone: '0904.889.991',
      driverExpYears: 12,
      driverBadges: ['Đối tác 5 sao', 'Đúng giờ tuyệt đối', 'Xe đời mới 2025'],
      driverReviews: [
        {
          id: 'rv-new-1',
          customer: 'Anh Quang Huy • Đoàn công tác 25 người',
          date: '20/11/2026',
          stars: 5,
          comment: 'Xe mới tinh chạy cực đầm, tài xế Nam lịch sự, ăn mặc gọn gàng và thông thạo đường.',
        },
        {
          id: 'rv-new-2',
          customer: 'Chị Ngọc Bích • Gia đình đi nghỉ dưỡng',
          date: '11/11/2026',
          stars: 5,
          comment: 'Rất hài lòng, xe đón đúng giờ từng điểm một, khoang nội thất sạch bóng.',
        },
      ],
      liveCapturePhoto: partnerLivePhotoUrl.trim(),
      exteriorPhotos: [partnerExteriorPhotoUrl.trim()],
      interiorPhotos: [partnerInteriorPhotoUrl.trim()],
      totalPrice: price,
      depositRequired: Math.round(price * pricingBounds.depositRate),
      note: partnerBidNote,
      status: 'PENDING',
    };
    setBids((prev) => [newBid, ...prev.filter((b) => b.id !== myBidId)]);
    setMyBidId(newBid.id);
    setBidModelFilter('ALL');
    notify(`Đã gửi báo giá ${formatVND(price)} • ${newBid.vehicleModel} • BS ${cleanPlate}. Chờ khách chọn!`);
    pushCustomerNotif('Có báo giá mới', `${newBid.partnerName} báo ${formatVND(price)} cho chuyến ${tripForm.tripCode} (${newBid.vehicleModel}).`, 'TRIP');
  };

  const handlePartnerMockLiveCamera = () => {
    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    setPartnerLivePhotoUrl('https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?w=800&q=80');
    notify(`Đã chụp ảnh xe trực tiếp qua Camera App lúc ${nowTime} (Gắn watermark GPS & Biển số)!`);
  };

  const handleSelectBidAndDeposit = (bid) => {
    setPaymentBid(bid);
    setPaymentStep('QR');
    setPaymentStartedAt(Date.now());
    setNowMs(Date.now());
    setQrFailed(false);
    setCopiedKey('');
  };

  const handleClosePayment = () => {
    if (paymentStep === 'CHECKING') return;
    setPaymentBid(null);
  };

  const handleCopy = (key, text) => {
    try {
      if (navigator.clipboard) navigator.clipboard.writeText(String(text));
    } catch (e) {
      // ignore
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1500);
  };

  const handleConfirmDeposit = (methodLabel = 'VietQR Ngân hàng') => {
    const bid = paymentBid;
    if (!bid) return;
    if (Date.now() - paymentStartedAt > DEPOSIT_HOLD_MIN * 60 * 1000) {
      notify('Đã hết thời gian giữ chỗ. Vui lòng chọn lại báo giá để tạo mã QR mới.');
      setPaymentBid(null);
      return;
    }
    setPaymentStep('CHECKING');
    setTimeout(() => {
      if (methodLabel === 'Ví TRAVEL CAR') {
        setWalletBalance((prev) => Math.max(0, prev - bid.depositRequired));
      }
      setCustomerTransactions((prev) => [
        {
          id: `GD-${Math.floor(100000 + Math.random() * 900000)}`,
          title: `Đặt cọc chuyến ${tripForm.tripCode} (${bid.partnerName})`,
          date: new Date().toLocaleString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
          amount: -bid.depositRequired,
          type: 'OUT',
          method: methodLabel,
          status: 'Đã đối soát',
        },
        ...prev,
      ]);
      setTripStatus('CONFIRMED');
      setTripArrivedAtDestination(false);
      setTripReview({ partnerStars: 0, driverStars: 0, comment: '', submitted: false });
      setDriverLiveGps({
        lat: DRIVER_GPS.lat,
        lng: DRIVER_GPS.lng,
        label: DRIVER_GPS.label,
        speedKmh: 40,
        progress: 0.15,
        updatedAt: new Date().toLocaleTimeString('vi-VN'),
      });
      setIsSimulatingGps(true);
      if (bid.id === myBidId) setPartnerJourneyOpen(true);
      setBids((prev) =>
        prev.map((item) => (item.id === bid.id ? { ...item, status: 'SELECTED' } : { ...item, status: 'REJECTED' }))
      );
      setCancelInfo(null);
      setPaymentBid(null);
      setPaymentStep('QR');
      setSuccessBid(bid);
      if (bid.id === myBidId) {
        pushPartnerNotif(
          'Bạn đã trúng thầu!',
          `Chuyến ${tripForm.tripCode}: khách đã đặt cọc ${formatVND(bid.depositRequired)}. Mở tab Đang chạy để xem lịch đón.`,
          'WIN'
        );
      } else if (myBidId) {
        pushPartnerNotif('Khách đã chọn nhà xe khác', `Chuyến ${tripForm.tripCode} đã có nhà xe nhận. Chuyến mới sẽ hiện tại tab Chuyến.`, 'JOB');
      }
    }, 1400);
  };

  const handleBroadcast = () => {
    if (sameDayTimeError) {
      notify('Giờ trả khách phải sau giờ đón khách (chuyến trong ngày).');
      return;
    }
    const newCode = `TC-${Math.floor(100000 + Math.random() * 900000)}`;
    setTripForm((prev) => ({ ...prev, tripCode: newCode }));
    setTripStatus('OPEN_FOR_BIDS');
    setTripArrivedAtDestination(false);
    setTripReview({ partnerStars: 0, driverStars: 0, comment: '', submitted: false });
    setBids(INITIAL_BIDS);
    setMyBidId(null);
    setBidModelFilter('ALL');
    setBroadcastAt(Date.now());
    setNowMs(Date.now());
    setCancelInfo(null);
    setSuccessBid(null);
    setPartnerFocus('LIST');
    setDeclinedJobIds((prev) => prev.filter((id) => id !== 'real'));
    setPartnerBidPrice(String(Math.round((pricingBounds.floorPrice * 1.08) / 10000) * 10000));
    notify(`Đã phát yêu cầu ${newCode}! Nhà xe thấy chuyến ngay trong App Nhà xe & có 30 phút để báo giá.`);
    pushPartnerNotif(
      'Chuyến mới mở thầu',
      `${newCode}: ${((pickupPoints[0] && pickupPoints[0].name) || '').split(',')[0]} → ${tripForm.destination.shortName} • ${VEHICLE_SPECS[tripForm.seats].name} • đón ${tripForm.pickupTime} ngày ${formatDateVi(tripForm.startDate)}. Báo giá trong 30 phút.`,
      'JOB'
    );
  };

  // ===== HỦY CHUYẾN & MỞ LẠI ĐẤU THẦU CHO KHÁCH CHỌN XE KHÁC =====
  const calcCustomerRefund = (reasonId) => {
    const reason = CUSTOMER_CANCEL_REASONS.find((r) => r.id === reasonId);
    const hrs = (new Date(`${tripForm.startDate}T${tripForm.pickupTime}:00`).getTime() - Date.now()) / 3600000;
    if (reason && reason.fullRefund) {
      return { pct: 100, hrs, label: 'Lý do không do lỗi của khách: hoàn 100% cọc' };
    }
    const tier = CANCEL_POLICY.find((t) => hrs >= t.minHours) || CANCEL_POLICY[CANCEL_POLICY.length - 1];
    return { pct: tier.refundPct, hrs, label: tier.label };
  };

  const openCancel = (by) => {
    setCancelModal({ open: true, by });
    setCancelReasonId('');
    setCancelNote('');
    setCancelError('');
  };

  const handleConfirmCancel = () => {
    const by = cancelModal.by;
    const list = by === 'PARTNER' ? PARTNER_CANCEL_REASONS : CUSTOMER_CANCEL_REASONS;
    const picked = list.find((r) => r.id === cancelReasonId);
    if (!picked) {
      setCancelError('Vui lòng chọn lý do hủy chuyến.');
      return;
    }
    if (picked.id === 'OTHER' && cancelNote.trim().length < 5) {
      setCancelError('Vui lòng ghi rõ lý do (ít nhất 5 ký tự).');
      return;
    }
    const selBid = bids.find((b) => b.status === 'SELECTED');
    const deposit = selBid ? selBid.depositRequired : 0;
    const refundPct = by === 'PARTNER' ? 100 : calcCustomerRefund(picked.id).pct;
    const refundAmount = Math.round((deposit * refundPct) / 100);
    if (refundAmount > 0) {
      setWalletBalance((prev) => prev + refundAmount);
      setCustomerTransactions((prev) => [
        {
          id: `GD-${Math.floor(100000 + Math.random() * 900000)}`,
          title: `Hoàn cọc hủy chuyến ${tripForm.tripCode} (${refundPct}%)`,
          date: new Date().toLocaleString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
          amount: refundAmount,
          type: 'IN',
          method: 'Hoàn về Ví TRAVEL CAR',
          status: 'Thành công',
        },
        ...prev,
      ]);
    }
    setCancelInfo({
      by,
      reason: picked.label + (cancelNote.trim() ? ` — ${cancelNote.trim()}` : ''),
      refundPct,
      refundAmount,
      keptAmount: deposit - refundAmount,
      tripCode: tripForm.tripCode,
      cancelledPartnerName: selBid?.partnerName || '',
      at: new Date().toLocaleString('vi-VN'),
    });

    setTripStatus('OPEN_FOR_BIDS');
    setBroadcastAt(Date.now());
    setNowMs(Date.now());
    setBids((prev) =>
      prev.map((b) =>
        b.status === 'SELECTED'
          ? { ...b, status: 'CANCELLED_REFUND' }
          : b.status === 'REJECTED'
          ? { ...b, status: 'PENDING' }
          : b
      )
    );
    setSuccessBid(null);
    setCancelModal({ open: false, by: null });
    if (by === 'CUSTOMER') {
      if (selBid && selBid.id === myBidId) {
        pushPartnerNotif('Khách đã hủy chuyến', `${tripForm.tripCode}: ${picked.label}. Phần cọc giữ lại (nếu có) bồi thường cho nhà xe & tài xế.`, 'CANCEL');
      }
    } else if (by === 'PARTNER') {
      pushCustomerNotif('Nhà xe đã hủy chuyến', `${tripForm.tripCode}: ${picked.label}. Bạn được hoàn 100% cọc và có thể chọn nhà xe khác.`, 'CANCEL');
    }
    notify(
      by === 'PARTNER'
        ? 'Nhà xe đã hủy nhận chuyến. Hoàn 100% cọc về Ví & mở lại danh sách nhà xe để bạn chọn xe mới!'
        : `Đã hủy chuyến (hoàn cọc ${refundPct}% về Ví). Danh sách các nhà xe khác đã mở lại bên dưới!`
    );
  };

  // In hoặc xuất PDF Hợp đồng điện tử
  const handlePrintContract = (bid) => {
    if (!bid) return;
    const approvedAddons = inTripAddons.filter((a) => a.status === 'APPROVED');
    const extraKm = approvedAddons.reduce((s, a) => s + a.detourKm, 0);
    const totalKmContract = pricingBounds.totalKm + extraKm;
    const addonsSum = approvedAddons.reduce((s, a) => s + a.fee, 0);
    const grandTotal = bid.totalPrice + addonsSum;
    const remainingBalance = Math.max(0, grandTotal - bid.depositRequired);
    const customerName =
      currentUser?.role === 'CUSTOMER'
        ? customerProfileForm.fullName || currentUser.name
        : pickupPoints[0]?.contactName || 'Đại diện Khách hàng';
    const customerPhone =
      currentUser?.role === 'CUSTOMER'
        ? customerProfileForm.phone || currentUser.phone
        : pickupPoints[0]?.contactPhone || '0901.222.333';
    const customerTax =
      currentUser?.role === 'CUSTOMER' && customerProfileForm.taxCode
        ? customerProfileForm.taxCode
        : 'Cung cấp khi xuất HĐĐT';
    const partnerTax =
      currentUser?.role === 'PARTNER' && currentUser.taxCode ? currentUser.taxCode : '0108924518';

    const addonsRowsHtml =
      approvedAddons.length > 0
        ? approvedAddons
            .map(
              (a, i) =>
                `<tr><td>Phụ lục phát sinh #${i + 1}: ${a.name} (+${a.detourKm}km, chờ ${a.waitHours}h)</td><td style="text-align:right">${formatVND(a.fee)}</td></tr>`
            )
            .join('')
        : `<tr><td>Phụ phí phát sinh dọc đường đã duyệt</td><td style="text-align:right">0đ</td></tr>`;

    const htmlDoc = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<title>Hợp đồng vận chuyển ${tripForm.tripCode} - TRAVEL CAR</title>
<style>
  body { font-family: "Times New Roman", Times, serif; color: #111; line-height: 1.45; padding: 24px 32px; max-width: 800px; margin: 0 auto; font-size: 14px; }
  .center { text-align: center; }
  .bold { font-weight: bold; }
  .uppercase { text-transform: uppercase; }
  h1 { font-size: 18px; margin: 12px 0 4px; }
  h2 { font-size: 14px; margin: 14px 0 6px; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; }
  table { width: 100%; border-collapse: collapse; margin: 8px 0; }
  th, td { border: 1px solid #334155; padding: 6px 8px; vertical-align: top; }
  th { background: #f1f5f9; text-align: left; }
  .grid-2 { display: flex; gap: 16px; }
  .col { flex: 1; border: 1px solid #94a3b8; padding: 8px 10px; border-radius: 4px; }
  .sign-box { display: flex; justify-content: space-between; margin-top: 24px; text-align: center; }
  .sign-col { width: 45%; }
  .stamp { display: inline-block; margin-top: 10px; padding: 6px 12px; border: 2px solid #059669; color: #059669; font-weight: bold; font-family: sans-serif; font-size: 11px; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
  <div class="center">
    <div class="bold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
    <div class="bold">Độc lập - Tự do - Hạnh phúc</div>
    <div>----------------***----------------</div>
    <h1 class="uppercase">HỢP ĐỒNG VẬN CHUYỂN HÀNH KHÁCH DU LỊCH & ĐẶT XE ĐIỆN TỬ</h1>
    <div><strong>Số hợp đồng:</strong> HĐĐT-${tripForm.tripCode} • <strong>Ngày lập:</strong> ${formatDateVi(tripForm.startDate)}</div>
  </div>

  <p><em>Căn cứ Bộ luật Dân sự 2015, Luật Đường bộ & Nghị định kinh doanh vận tải bằng xe ô tô hiện hành; căn cứ xác nhận đặt cọc điện tử qua sàn giao dịch TRAVEL CAR, hai bên thống nhất ký kết hợp đồng với các điều khoản sau:</em></p>

  <div class="grid-2">
    <div class="col">
      <div class="bold uppercase">BÊN A (BÊN THUÊ XE / KHÁCH HÀNG)</div>
      <div><strong>Đại diện:</strong> ${customerName}</div>
      <div><strong>Điện thoại:</strong> ${customerPhone}</div>
      <div><strong>Mã số thuế:</strong> ${customerTax}</div>
      <div><strong>Yêu cầu hóa đơn đỏ VAT:</strong> ${tripForm.requireVat ? 'Có xuất hóa đơn GTGT (8%)' : 'Không lấy hóa đơn VAT'}</div>
    </div>
    <div class="col">
      <div class="bold uppercase">BÊN B (ĐƠN VỊ VẬN TẢI / NHÀ XE)</div>
      <div><strong>Đơn vị:</strong> ${bid.partnerName}</div>
      <div><strong>Mã số thuế:</strong> ${partnerTax}</div>
      <div><strong>Tài xế phụ trách:</strong> ${bid.driverName} (${bid.driverPhone})</div>
      <div><strong>Phương tiện:</strong> ${bid.vehicleModel} • Đời ${bid.manufactureYear}</div>
      <div><strong>Biển kiểm soát:</strong> ${bid.licensePlateFull} (${VEHICLE_SPECS[tripForm.seats].name})</div>
    </div>
  </div>

  <h2>ĐIỀU 1: LỘ TRÌNH VẬN CHUYỂN & THỜI GIAN</h2>
  <table>
    <tr><th style="width:32%">Hình thức & Số ngày</th><td>${tripForm.tripMode === 'ROUND_TRIP' ? 'Khứ hồi (2 chiều)' : 'Một chiều'} • ${billableDays} ngày tính cước (${formatDateVi(tripForm.startDate)} đến ${formatDateVi(tripForm.endDate)})</td></tr>
    <tr><th>Thời gian đón – trả</th><td>Đón lúc <strong>${tripForm.pickupTime}</strong> ngày ${formatDateVi(tripForm.startDate)} • Trả khách dự kiến <strong>${tripForm.dropoffTime}</strong> ngày ${formatDateVi(tripForm.endDate)}</td></tr>
    <tr><th>Điểm đón khách (${pickupPoints.length} điểm)</th><td>${pickupPoints.map((p, idx) => `#${idx + 1} (${p.eta}): ${p.name}`).join('<br/>')}</td></tr>
    <tr><th>Điểm đến / Trả khách</th><td>${tripForm.destination.name}</td></tr>
    <tr><th>Tổng cự ly lộ trình</th><td><strong>${totalKmContract} km</strong> (Lộ trình gốc: ${pricingBounds.totalKm} km${extraKm > 0 ? ` + Phát sinh: ${extraKm} km` : ''})</td></tr>
  </table>

  <h2>ĐIỀU 2: GIÁ TRỊ HỢP ĐỒNG, ĐẶT CỌC & THANH TOÁN</h2>
  <table>
    <tr><th>Khoản mục chi phí</th><th style="text-align:right;width:32%">Thành tiền (VNĐ)</th></tr>
    <tr><td>Giá cước vận chuyển trọn gói theo hợp đồng (${pricingBounds.totalKm} km${tripForm.requireVat ? ', đã gồm VAT 8%' : ''})</td><td style="text-align:right"><strong>${formatVND(bid.totalPrice)}</strong></td></tr>
    ${addonsRowsHtml}
    <tr><td class="bold">TỔNG GIÁ TRỊ THANH TOÁN HỢP ĐỒNG</td><td style="text-align:right" class="bold">${formatVND(grandTotal)}</td></tr>
    <tr><td>Số tiền Khách hàng đã đặt cọc qua sàn TRAVEL CAR (Đã xác nhận)</td><td style="text-align:right;color:#047857" class="bold">- ${formatVND(bid.depositRequired)}</td></tr>
    <tr style="background:#fff7ed"><td class="bold uppercase">SỐ TIỀN CẦN THANH TOÁN NỐT LÚC TRẢ KHÁCH</td><td style="text-align:right;color:#c2410c;font-size:16px" class="bold">${formatVND(remainingBalance)}</td></tr>
  </table>

  <h2>ĐIỀU 3: CAM KẾT PHÁP LÝ & XUẤT HÓA ĐƠN THUẾ</h2>
  <p>1. Bên B cam kết điều động đúng loại xe <strong>${bid.vehicleModel}</strong>, đời <strong>${bid.manufactureYear}</strong>, biển số <strong>${bid.licensePlateFull}</strong> và tài xế có đầy đủ giấy phép lái xe hạng phù hợp, bảo hiểm trách nhiệm dân sự hành khách.<br/>
  2. Hợp đồng điện tử này là căn cứ pháp lý hợp lệ để Bên B lập hóa đơn điện tử GTGT kê khai với Cơ quan Thuế và bảo vệ quyền lợi thanh toán của Bên A.<br/>
  3. Mọi điểm phát sinh ngoài hợp đồng đều được xác nhận trên ứng dụng TRAVEL CAR trước khi thực hiện và cộng trực tiếp vào số tiền thanh toán lúc trả khách.</p>

  <div class="sign-box">
    <div class="sign-col">
      <div class="bold uppercase">ĐẠI DIỆN BÊN A (KHÁCH HÀNG)</div>
      <div class="stamp">ĐÃ XÁC THỰC & ĐẶT CỌC ĐIỆN TỬ<br/>${customerName} • ${customerPhone}</div>
    </div>
    <div class="sign-col">
      <div class="bold uppercase">ĐẠI DIỆN BÊN B (NHÀ XE)</div>
      <div class="stamp">ĐÃ KÝ SỐ NHẬN CHUYẾN<br/>${bid.partnerName}</div>
    </div>
  </div>
</body>
</html>`;

    const printWin = window.open('', '_blank', 'width=860,height=900');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(htmlDoc);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        printWin.print();
      }, 300);
    } else {
      notify('Trình duyệt đang chặn cửa sổ bật lên (Popup). Vui lòng cho phép mở cửa sổ để in PDF!');
    }
  };

  const handleDownloadContractFile = (bid) => {
    if (!bid) return;
    const approvedAddons = inTripAddons.filter((a) => a.status === 'APPROVED');
    const extraKm = approvedAddons.reduce((s, a) => s + a.detourKm, 0);
    const totalKmContract = pricingBounds.totalKm + extraKm;
    const addonsSum = approvedAddons.reduce((s, a) => s + a.fee, 0);
    const grandTotal = bid.totalPrice + addonsSum;
    const remainingBalance = Math.max(0, grandTotal - bid.depositRequired);
    const customerName =
      currentUser?.role === 'CUSTOMER'
        ? customerProfileForm.fullName || currentUser.name
        : pickupPoints[0]?.contactName || 'Đại diện Khách hàng';
    const customerPhone =
      currentUser?.role === 'CUSTOMER'
        ? customerProfileForm.phone || currentUser.phone
        : pickupPoints[0]?.contactPhone || '0901.222.333';

    const content = `CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
Độc lập - Tự do - Hạnh phúc
-----------------------------------------
HỢP ĐỒNG VẬN CHUYỂN HÀNH KHÁCH DU LỊCH & ĐẶT XE ĐIỆN TỬ
Số hợp đồng: HĐĐT-${tripForm.tripCode}
Ngày lập: ${formatDateVi(tripForm.startDate)}

I. THÔNG TIN CÁC BÊN
1. BÊN A (KHÁCH HÀNG):
- Đại diện: ${customerName}
- Điện thoại: ${customerPhone}
- Hóa đơn đỏ VAT: ${tripForm.requireVat ? 'Có xuất hóa đơn GTGT (8%)' : 'Không lấy hóa đơn VAT'}

2. BÊN B (ĐƠN VỊ VẬN TẢI / NHÀ XE):
- Đơn vị vận tải: ${bid.partnerName}
- Tài xế phụ trách: ${bid.driverName} - SĐT: ${bid.driverPhone}
- Loại xe cam kết: ${bid.vehicleModel} (Đời ${bid.manufactureYear} - ${VEHICLE_SPECS[tripForm.seats].name})
- Biển kiểm soát: ${bid.licensePlateFull}

II. LỘ TRÌNH & CỰ LY VẬN CHUYỂN
- Hình thức: ${tripForm.tripMode === 'ROUND_TRIP' ? 'Khứ hồi' : 'Một chiều'} (${billableDays} ngày tính cước)
- Thời gian đón: ${tripForm.pickupTime} ngày ${formatDateVi(tripForm.startDate)}
- Thời gian trả dự kiến: ${tripForm.dropoffTime} ngày ${formatDateVi(tripForm.endDate)}
- Điểm đón khách:
${pickupPoints.map((p, i) => `  + Điểm #${i + 1} (${p.eta}): ${p.name}`).join('\n')}
- Điểm đến chính: ${tripForm.destination.name}
- Tổng quãng đường: ${totalKmContract} km (Gốc: ${pricingBounds.totalKm} km${extraKm > 0 ? ` + Phát sinh: ${extraKm} km` : ''})

III. GIÁ TRỊ HỢP ĐỒNG & THANH TOÁN
- Giá cước vận chuyển gốc: ${formatVND(bid.totalPrice)}
- Phụ phí phát sinh dọc đường (${approvedAddons.length} điểm): ${formatVND(addonsSum)}
${approvedAddons.map((a, i) => `  + Phát sinh #${i + 1}: ${a.name} (+${a.detourKm}km, chờ ${a.waitHours}h) = ${formatVND(a.fee)}`).join('\n')}
- TỔNG GIÁ TRỊ HỢP ĐỒNG: ${formatVND(grandTotal)}
- ĐÃ ĐẶT CỌC QUA SÀN TRAVEL CAR: ${formatVND(bid.depositRequired)}
- CẦN THANH TOÁN NỐT LÚC TRẢ KHÁCH: ${formatVND(remainingBalance)}

IV. XÁC NHẬN ĐIỆN TỬ
- Bên A đã xác nhận và thanh toán tiền cọc qua hệ thống TRAVEL CAR.
- Bên B đã ký số xác nhận điều động đúng xe, đúng tài xế và xuất hóa đơn thuế theo quy định.
`;

    const blob = new Blob(['\uFEFF' + content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HopDong_${tripForm.tripCode}_${bid.licensePlateFull.replace(/[^a-zA-Z0-9]/g, '')}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify(`Đã tải về file Hợp đồng điện tử HĐĐT-${tripForm.tripCode}!`);
  };

  // ===== BẢNG CHUYẾN CỦA NHÀ XE =====
  const handleDeclineJob = (jobId) => {
    setDeclinedJobIds((prev) => [...prev, jobId]);
    notify('Đã bỏ qua chuyến. Bỏ qua không bị trừ điểm uy tín.');
  };

  const handleAcceptJob = (job) => {
    if (job.isReal) {
      setPartnerFocus('REAL');
      return;
    }
    const veh = partnerFleet.find((v) => v.seats === job.seats && isBiddable(v) && !vehicleConflictForJob(v, job));
    setMockSheet({
      jobId: job.id,
      vehId: veh ? veh.id : '',
      price: String(Math.round((job.floor * 1.08) / 10000) * 10000),
    });
  };

  const handleSubmitMockBid = () => {
    const job = MOCK_OPEN_JOBS.find((j) => j.id === mockSheet.jobId);
    if (!job) return;
    const price = Number(mockSheet.price);
    if (!mockSheet.vehId) {
      notify('Vui lòng chọn 1 xe đang Sẵn sàng.');
      return;
    }
    const mockVeh = partnerFleet.find((v) => v.id === mockSheet.vehId);
    if (!mockVeh || !isBiddable(mockVeh) || vehicleConflictForJob(mockVeh, job)) {
      notify('Xe này không còn đấu thầu được (khóa giấy tờ hoặc trùng lịch).');
      return;
    }
    if (price < job.floor || price > job.ceiling) {
      notify(`Giá phải trong khung ${formatVND(job.floor)} – ${formatVND(job.ceiling)}.`);
      return;
    }
    setMockBids((prev) => ({ ...prev, [job.id]: price }));
    setMockSheet(null);
    notify(`Đã gửi báo giá ${formatVND(price)} cho chuyến ${job.pickupName} → ${job.destName}.`);
  };

  const currentAddonPrice = useMemo(() => {
    const spec = VEHICLE_SPECS[tripForm.seats];
    return Math.round(Number(addonDetourKm) * spec.addonKm + Number(addonWaitHours) * spec.addonHr);
  }, [tripForm.seats, addonDetourKm, addonWaitHours]);

  const addonRouteBase: AddonRouteBase = useMemo(() => {
    const lastPickedUp = [...pickupPoints].reverse().find((point) => point.pickedUp);
    const origin = tripStatus === 'IN_PROGRESS' && lastPickedUp ? lastPickedUp : pickupPoints[0] || DRIVER_GPS;
    const originId = lastPickedUp?.id || pickupPoints[0]?.id;
    const fixedStops =
      tripStatus === 'IN_PROGRESS'
        ? pickupPoints.filter((point) => !point.pickedUp && point.id !== originId)
        : pickupPoints.slice(1);
    const existingAddons = inTripAddons
      .filter(
        (addon) =>
          addon.status === 'APPROVED' &&
          Number.isFinite(addon.lat) &&
          Number.isFinite(addon.lng)
      )
      .sort((a, b) => (a.routeOrder ?? Number.MAX_SAFE_INTEGER) - (b.routeOrder ?? Number.MAX_SAFE_INTEGER));
    return {
      origin,
      fixedStops,
      existingAddons,
      destination: tripForm.destination,
    };
  }, [tripStatus, pickupPoints, inTripAddons, tripForm.destination]);

  useEffect(() => {
    if (!addonLocation) {
      setIsCalculatingAddonRoute(false);
      setAddonRouteError('');
      return undefined;
    }

    addonRoutePlanControllerRef.current?.abort();
    const controller = new AbortController();
    addonRoutePlanControllerRef.current = controller;
    setIsCalculatingAddonRoute(true);
    setAddonRouteError('');

    void calculateAddonInsertionPlan(addonRouteBase, addonLocation, controller.signal)
      .then((plan) => {
        if (controller.signal.aborted) return;
        setAddonDetourKm(plan.detourKm);
        setAddonRouteOrder(plan.routeOrder);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setAddonRouteError(error instanceof Error ? error.message : 'Không thể tính độ lệch tuyến.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsCalculatingAddonRoute(false);
      });

    return () => controller.abort();
  }, [addonLocation, addonRouteBase]);

  const routePreviewStops = useMemo(() => {
    const stops = pickupPoints.map((point, index) => ({
      id: point.id,
      label: `Điểm đón ${index + 1}: ${point.name}`,
      lat: point.lat,
      lng: point.lng,
    }));
    const addonsForPreview = inTripAddons
      .filter((addon) => addon.status !== 'REJECTED' && Number.isFinite(addon.lat) && Number.isFinite(addon.lng))
      .sort((a, b) => (a.routeOrder ?? Number.MAX_SAFE_INTEGER) - (b.routeOrder ?? Number.MAX_SAFE_INTEGER));
    addonsForPreview.forEach((addon) =>
      stops.push({
        id: addon.id,
        label: `Điểm phát sinh: ${addon.name}`,
        lat: addon.lat,
        lng: addon.lng,
      })
    );
    if (addonLocation) {
      const previewStop = {
        id: 'addon-preview',
        label: `Điểm phát sinh: ${addonLocation.name}`,
        lat: addonLocation.lat,
        lng: addonLocation.lng,
      };
      stops.splice(
        pickupPoints.length + Math.min(addonRouteOrder, addonsForPreview.length),
        0,
        previewStop
      );
    }
    stops.push({
      id: 'destination-preview',
      label: `Điểm đến: ${tripForm.destination.name}`,
      lat: tripForm.destination.lat,
      lng: tripForm.destination.lng,
    });
    return stops;
  }, [pickupPoints, inTripAddons, addonLocation, addonRouteOrder, tripForm.destination]);

  const routeAddonStops = useMemo(
    () =>
      inTripAddons.filter(
        (addon) => addon.status === 'APPROVED' && Number.isFinite(addon.lat) && Number.isFinite(addon.lng)
      ).sort((a, b) => (a.routeOrder ?? Number.MAX_SAFE_INTEGER) - (b.routeOrder ?? Number.MAX_SAFE_INTEGER)),
    [inTripAddons]
  );

  const handleRequestInTripAddon = () => {
    if (!addonLocation) {
      notify('Hãy nhập địa chỉ hoặc tọa độ rồi bấm “Tìm trên bản đồ” và chọn vị trí trước khi thêm điểm.');
      return;
    }
    if (isCalculatingAddonRoute || addonRouteError) {
      notify(addonRouteError || 'Đang tính tuyến đường, vui lòng đợi hoàn tất.');
      return;
    }
    const newAddon = {
      id: `addon-${Date.now()}`,
      name: addonLocation.name || addonName,
      lat: addonLocation.lat,
      lng: addonLocation.lng,
      detourKm: Number(addonDetourKm),
      routeOrder: addonRouteOrder,
      waitHours: Number(addonWaitHours),
      fee: currentAddonPrice,
      status: 'PENDING_PARTNER',
    };
    setInTripAddons((prev) => [...prev, newAddon]);
    setAddonLocation(null);
    setAddonName('');
    setAddonLocationResults([]);
    setAddonLocationError('');
    setAddonRouteError('');
    setShowAddonSheet(false);
    setShowRoutePreview(true);
    notify('Đã gửi yêu cầu thêm điểm phát sinh sang App Nhà xe / Tài xế duyệt!');
    pushPartnerNotif('Khách xin thêm điểm phát sinh', `${newAddon.name} (+${addonDetourKm}km, chờ ${addonWaitHours}h) → +${formatVND(currentAddonPrice)}. Chấp nhận hoặc từ chối ở tab Chuyến.`, 'ADDON');
  };

  const handlePartnerApproveAddon = async (addonId, approved) => {
    const addon = inTripAddons.find((item) => item.id === addonId);
    if (!addon) return;
    if (!approved) {
      setInTripAddons((prev) =>
        prev.map((item) => (item.id === addonId ? { ...item, status: 'REJECTED' } : item))
      );
      notify('Đã từ chối điểm phát sinh.');
      return;
    }

    try {
      const routePlan = await calculateAddonInsertionPlan(addonRouteBase, addon);
      setInTripAddons((prev) => {
        const approvedStops = prev
          .filter((item) => item.status === 'APPROVED' && item.id !== addonId)
          .sort((a, b) => (a.routeOrder ?? Number.MAX_SAFE_INTEGER) - (b.routeOrder ?? Number.MAX_SAFE_INTEGER));
        approvedStops.splice(routePlan.routeOrder, 0, addon);
        const spec = VEHICLE_SPECS[tripForm.seats];
        return prev.map((item) => {
          const routeIndex = approvedStops.findIndex((stop) => stop.id === item.id);
          if (item.id === addonId) {
            return {
              ...item,
              status: 'APPROVED',
              detourKm: routePlan.detourKm,
              routeOrder: routeIndex,
              fee: Math.round(routePlan.detourKm * spec.addonKm + item.waitHours * spec.addonHr),
            };
          }
          return routeIndex >= 0 ? { ...item, routeOrder: routeIndex } : item;
        });
      });
      notify(`Đã duyệt điểm phát sinh, lệch tuyến ${routePlan.detourKm.toFixed(1)} km và cập nhật tuyến tài xế.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Không thể tính tuyến để duyệt điểm phát sinh.');
    }
  };

  const approvedAddonsTotal = useMemo(
    () => inTripAddons.filter((a) => a.status === 'APPROVED').reduce((s, a) => s + a.fee, 0),
    [inTripAddons]
  );

  const calendarGridDays = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 14; i += 1) {
      arr.push(addDaysToDateStr(calendarStart, i));
    }
    return arr;
  }, [calendarStart]);

  const remainingSec = broadcastAt ? Math.max(0, 1800 - Math.floor((nowMs - broadcastAt) / 1000)) : 0;
  const bidExpired = !!broadcastAt && remainingSec === 0;
  const countdownLabel = `${String(Math.floor(remainingSec / 60)).padStart(2, '0')}:${String(remainingSec % 60).padStart(2, '0')}`;
  const myBid = bids.find((b) => b.id === myBidId) || null;
  const matchingVehicles = partnerFleet.filter((v) => v.seats === tripForm.seats);
  const selectedVeh = partnerFleet.find((v) => v.id === selectedFleetVehicleId) || null;
  const yearNumNow = Number(partnerManufactureYear);
  const bidChecks = [
    { label: 'Ảnh live', ok: !!partnerLivePhotoUrl.trim() },
    { label: 'Biển số', ok: partnerLicensePlate.trim().length >= 7 },
    { label: 'Đời xe', ok: yearNumNow >= 2015 && yearNumNow <= 2027 },
    { label: 'Ngoại thất', ok: !!partnerExteriorPhotoUrl.trim() },
    { label: 'Nội thất', ok: !!partnerInteriorPhotoUrl.trim() },
  ];
  const roundTo10k = (v) => Math.round(v / 10000) * 10000;
  const quickPrices = [
    { label: 'Giá sàn', value: pricingBounds.floorPrice },
    { label: 'Cạnh tranh', value: roundTo10k(pricingBounds.floorPrice * 1.08) },
    { label: 'Trung bình', value: roundTo10k((pricingBounds.floorPrice + pricingBounds.ceilingPrice) / 2) },
  ];
  const bidPriceNum = Number(partnerBidPrice);
  const priceOutOfRange =
    !!partnerBidPrice && (bidPriceNum < pricingBounds.floorPrice || bidPriceNum > pricingBounds.ceilingPrice);

  const selectedBid = bids.find((b) => b.status === 'SELECTED') || null;
  const isBookedTrip = (tripStatus === 'CONFIRMED' || tripStatus === 'IN_PROGRESS') && !!selectedBid;
  const isWinner =
    !!myBid && myBid.status === 'SELECTED' && (tripStatus === 'CONFIRMED' || tripStatus === 'IN_PROGRESS');
  const handleSubmitTripReview = () => {
    if (tripStatus !== 'COMPLETED' || !selectedBid || tripReview.submitted) return;
    if (!tripReview.partnerStars || !tripReview.driverStars) {
      notify('Vui lòng chọn số sao cho cả nhà xe và tài xế.');
      return;
    }

    const now = new Date();
    const date = now.toLocaleDateString('vi-VN');
    const comment = tripReview.comment.trim() || 'Khách không để lại bình luận.';
    const partnerReview = {
      id: `pr-${Date.now()}`,
      customer: currentUser?.name || 'Khách hàng',
      date,
      stars: tripReview.partnerStars,
      comment,
    };
    const driverReview = {
      id: `dr-${Date.now()}`,
      customer: currentUser?.name || 'Khách hàng',
      date,
      stars: tripReview.driverStars,
      comment,
    };

    setBids((previousBids) =>
      previousBids.map((bid) => {
        if (bid.id !== selectedBid.id) return bid;

        const completedTrips = Number(bid.completedTrips) || 0;
        const partnerRating = Number(bid.rating) || 0;
        const driverReviews = bid.driverReviews || [];
        const driverRating =
          typeof bid.driverRating === 'number'
            ? bid.driverRating
            : driverReviews.reduce((total, item) => total + item.stars, 0) / Math.max(1, driverReviews.length);
        const driverRatingCount = driverReviews.length || completedTrips || 1;

        return {
          ...bid,
          rating: Number(((partnerRating * completedTrips + tripReview.partnerStars) / (completedTrips + 1)).toFixed(2)),
          driverRating: Number(((driverRating * driverRatingCount + tripReview.driverStars) / (driverRatingCount + 1)).toFixed(2)),
          completedTrips: completedTrips + 1,
          partnerReviews: [...(bid.partnerReviews || []), partnerReview],
          driverReviews: [...driverReviews, driverReview],
        };
      })
    );
    setTripReview((previous) => ({ ...previous, submitted: true }));
    notify('Cảm ơn bạn! Đánh giá đã được ghi nhận và tính vào xếp hạng gợi ý.');
  };

  const showRealDetail = !!broadcastAt && (isWinner || partnerFocus === 'REAL');
  const canGoBack =
    !!currentUser && (bottomTab !== 'HOME' || (activeAppRole === 'PARTNER' && showRealDetail && !isWinner));
  const handleBack = () => {
    if (placeDetailId) {
      setPlaceDetailId(null);
      return;
    }
    if (bottomTab === 'PROFILE' && profileSection !== 'OVERVIEW') {
      setProfileSection('OVERVIEW');
      return;
    }
    if (bottomTab === 'FLEET' && garageView !== 'VEHICLES') {
      setGarageView('VEHICLES');
      return;
    }
    if (bottomTab !== 'HOME') {
      setBottomTab('HOME');
      return;
    }
    if (activeAppRole === 'PARTNER' && partnerFocus === 'REAL') setPartnerFocus('LIST');
  };
  const addedPlaceIds = inTripAddons.filter((a) => a.placeId).map((a) => a.placeId);
  const cancellablePlaceIds = inTripAddons
    .filter((a) => a.placeId && ['PENDING_PARTNER', 'REJECTED'].includes(a.status))
    .map((a) => a.placeId);
  const placeDetail = placeDetailId ? places.find((p) => p.id === placeDetailId) : null;
  const navStop = navStopId ? inTripAddons.find((a) => a.id === navStopId) : null;
  const navPlace = navStop ? places.find((p) => p.id === navStop.placeId) : null;
  const approvedPlaceStops = inTripAddons.filter((a) => a.placeId && a.status === 'APPROVED');
  const placeBonusTotal = placeVisits.reduce((sum, v) => sum + (v.driverShare || 0), 0);
  // Lịch giữ xe của chuyến đã trúng thầu -> dùng để chống nhận chuyến trùng lịch
  const wonBooking =
    isWinner && myBid
      ? {
          plate: myBid.licensePlateFull,
          start: tripForm.startDate,
          end: billableDateList[billableDateList.length - 1],
          code: tripForm.tripCode,
        }
      : null;
  const vehicleConflictForJob = (veh, job) => {
    if (!wonBooking || job.isReal || veh.licensePlate !== wonBooking.plate) return '';
    const jobEnd = addDaysToDateStr(job.startDate, Math.max(1, job.days) - 1);
    return job.startDate <= wonBooking.end && jobEnd >= wonBooking.start ? `Trùng lịch chuyến ${wonBooking.code}` : '';
  };
  const fleetStats = {
    ready: partnerFleet.filter((v) => isBiddable(v)).length,
    onTrip: partnerFleet.filter((v) => v.status === 'ON_TRIP').length,
    maint: partnerFleet.filter((v) => v.status === 'MAINTENANCE').length,
    locked: partnerFleet.filter((v) => v.status === 'AVAILABLE' && !isBiddable(v)).length,
  };
  const fleetCalDays = Array.from({ length: 7 }, (_, i) => addDaysToDateStr(fleetCalStart, i));
  const fleetDriverSheetVeh = vehicleSheet ? vehicleSheet.draft : null;
  const totalPax = pickupPoints.reduce((sum, p) => sum + (Number(p.passengers) || 0), 0);
  const realJob = {
    id: 'real',
    isReal: true,
    seats: tripForm.seats,
    pickupName: ((pickupPoints[0] && pickupPoints[0].name) || '').split(',')[0],
    lat: (pickupPoints[0] && pickupPoints[0].lat) || 21.02,
    lng: (pickupPoints[0] && pickupPoints[0].lng) || 105.83,
    destName: tripForm.destination.shortName,
    startDate: tripForm.startDate,
    time: tripForm.pickupTime,
    days: billableDays,
    pax: totalPax,
    mode: tripForm.tripMode === 'ROUND_TRIP' ? 'Khứ hồi' : 'Một chiều',
    floor: pricingBounds.floorPrice,
    ceiling: pricingBounds.ceilingPrice,
  };
  const realJobOpen = !!broadcastAt && tripStatus === 'OPEN_FOR_BIDS' && (!bidExpired || !!myBid);
  const boardJobs = [...(realJobOpen ? [realJob] : []), ...MOCK_OPEN_JOBS]
    .filter((j) => !declinedJobIds.includes(j.id))
    .map((j) => ({ ...j, distKm: haversineKm(DRIVER_GPS.lat, DRIVER_GPS.lng, j.lat, j.lng) }))
    .sort((a, b) => {
      if (jobSort === 'SOON') return `${a.startDate}T${a.time}`.localeCompare(`${b.startDate}T${b.time}`);
      if (jobSort === 'PRICE') return b.floor - a.floor;
      return a.distKm - b.distKm;
    });
  const paymentHoldSec = paymentStartedAt
    ? Math.max(0, DEPOSIT_HOLD_MIN * 60 - Math.floor((nowMs - paymentStartedAt) / 1000))
    : 0;
  const transferContent = `${tripForm.tripCode.replace('-', '')} COC`;
  const depositAmount = paymentBid ? paymentBid.depositRequired : 0;
  const qrUrl = `https://img.vietqr.io/image/${ADMIN_ACCOUNT.bankId}-${ADMIN_ACCOUNT.accountNo}-compact2.png?amount=${depositAmount}&addInfo=${encodeURIComponent(
    transferContent
  )}&accountName=${encodeURIComponent(ADMIN_ACCOUNT.accountName)}`;
  const cancelList = cancelModal.by === 'PARTNER' ? PARTNER_CANCEL_REASONS : CUSTOMER_CANCEL_REASONS;
  const cancelPreview =
    cancelModal.open && cancelModal.by === 'CUSTOMER' && cancelReasonId ? calcCustomerRefund(cancelReasonId) : null;
  const cancelDeposit = selectedBid ? selectedBid.depositRequired : 0;
  const mockSheetJob = mockSheet ? MOCK_OPEN_JOBS.find((j) => j.id === mockSheet.jobId) : null;

  if (!currentUser) {
    const inputCls =
      'w-full px-3.5 py-3 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100 bg-slate-50 placeholder:text-slate-400 transition';
    return (
      <div className="auth-shell relative min-h-screen overflow-hidden bg-slate-950 px-4 py-5 font-sans text-slate-100">
        <div className="relative z-10 mx-auto w-full max-w-md space-y-4">
          <header className="auth-hero relative isolate overflow-hidden rounded-[28px] border border-white/10 bg-[#071725] px-5 pb-5 pt-5 shadow-2xl">
            <img
              src="/halong-sunny.jpg"
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-[#071725]/90 via-[#071725]/60 to-[#071725]/15" />
            <div className="relative flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-slate-950/45 shadow-lg backdrop-blur">
                  <img src="/travel-car-mark.png" alt="" className="h-10 w-10 object-contain" />
                </div>
                <div>
                  <div className="text-sm font-black tracking-[0.16em] text-white">TRAVEL CAR</div>
                  <div className="mt-0.5 text-[9px] font-bold tracking-[0.12em] text-cyan-100/80">ĐỒNG HÀNH TRÊN MỌI CUNG ĐƯỜNG</div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1.5 text-[9px] font-bold text-white/90">
                <ShieldCheck className="h-3.5 w-3.5" />
                HỢP ĐỒNG SỐ
              </div>
            </div>
            <div className="relative mt-5">
              <h1 className="max-w-[250px] text-[25px] font-black leading-[1.12] tracking-tight text-white">
                Đi xa hơn,
                <span className="block text-cyan-200">an tâm hơn.</span>
              </h1>
              <p className="mt-2 max-w-[245px] text-[11px] leading-relaxed text-white/75">
                Đặt xe du lịch 4–45 chỗ nhanh chóng, kết nối hành trình dễ dàng.
              </p>
            </div>
            <a
              href="https://commons.wikimedia.org/wiki/File:Ha_Long_Bay_on_a_sunny_day.jpg"
              target="_blank"
              rel="noreferrer"
              className="absolute bottom-2 right-3 z-10 text-[8px] font-medium text-white/70 hover:text-white"
            >
              Ảnh: Disdero • CC BY-SA 3.0
            </a>
          </header>

          <div className="space-y-3.5 rounded-[26px] bg-white p-4 text-slate-900 shadow-[0_12px_36px_rgba(15,23,42,0.08)]">
            <div className="mb-3">
              <h2 className="text-base font-black tracking-tight text-slate-900">
                {authOtpSent ? 'Xác thực tài khoản' : authMode === 'REGISTER' ? 'Tạo tài khoản mới' : 'Chào mừng bạn trở lại'}
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {authOtpSent ? 'Nhập mã xác thực để tiếp tục hành trình.' : 'Đăng nhập để bắt đầu hành trình của bạn.'}
              </p>
            </div>
            {(authOtpSent || authMode === 'REGISTER') && (
              <div className="flex items-center gap-2 -mb-1">
                <button
                  type="button"
                  onClick={() => {
                    if (authOtpSent) setAuthOtpSent(false);
                    else setAuthMode('LOGIN');
                    setAuthError('');
                  }}
                  aria-label="Quay lại"
                  className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-800"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <span className="text-xs font-bold text-slate-500">{authOtpSent ? 'Quay lại nhập thông tin' : 'Quay lại đăng nhập'}</span>
              </div>
            )}

            {savedAccount && authMode === 'LOGIN' && !authOtpSent && (
              <div className="bg-gradient-to-r from-emerald-50 to-sky-50 border-2 border-emerald-300 rounded-2xl p-3 space-y-2">
                <div className="flex items-center gap-3">
                  <DriverAvatar name={savedAccount.user.name} size={48} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold text-emerald-700">Tài khoản đã lưu trên máy này</div>
                    <div className="text-sm font-black text-slate-900 truncate">{savedAccount.user.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {savedAccount.user.role === 'PARTNER' ? 'Nhà xe' : savedAccount.user.role === 'PLACE' ? 'Đối tác địa điểm' : 'Khách hàng'} • {savedAccount.user.phone}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleBiometricLogin}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  Đăng nhập bằng Face ID / quét mặt
                </button>
                <button
                  type="button"
                  onClick={() => {
                    removeSavedAccount();
                    setSavedAccount(null);
                    setSecurityState((p) => ({ ...p, biometricLogin: false }));
                  }}
                  className="w-full text-[11px] font-bold text-slate-500 hover:underline"
                >
                  Xóa tài khoản đã lưu / dùng tài khoản khác
                </button>
              </div>
            )}

            <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-bold">
              {[
                { id: 'LOGIN', label: 'Đăng nhập' },
                { id: 'REGISTER', label: 'Đăng ký mới' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setAuthMode(m.id);
                    setAuthOtpSent(false);
                    setAuthError('');
                  }}
                  className={`flex-1 py-2 rounded-lg transition ${authMode === m.id ? 'bg-gradient-to-r from-sky-600 to-cyan-600 text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'CUSTOMER', label: 'Khách hàng', desc: 'Đặt xe' },
                { id: 'PARTNER', label: 'Nhà xe / TX', desc: 'Gara & đấu thầu' },
                { id: 'PLACE', label: 'Địa điểm', desc: 'Nhà hàng, KS, resort' },
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  disabled={authOtpSent}
                  onClick={() => setAuthRole(r.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                    authRole === r.id
                      ? r.id === 'PARTNER'
                        ? 'border-orange-500 bg-orange-50'
                        : r.id === 'PLACE'
                        ? 'border-emerald-500 bg-emerald-50'
                        : 'border-sky-500 bg-sky-50'
                      : 'border-slate-200 bg-white'
                  } ${authOtpSent ? 'opacity-60' : ''}`}
                >
                  <div className="text-xs font-black">{r.label}</div>
                  <div className="text-[10px] text-slate-500">{r.desc}</div>
                </button>
              ))}
            </div>

            {/* Chuyển đổi đăng nhập/đăng ký bằng Số điện thoại hoặc Email */}
            <div className="grid grid-cols-2 gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200 text-xs font-bold">
              <button
                type="button"
                disabled={authOtpSent}
                onClick={() => {
                  setAuthMethod('PHONE');
                  setAuthError('');
                }}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition ${
                  authMethod === 'PHONE' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-500'
                }`}
              >
                <Phone className="w-3.5 h-3.5" /> Số điện thoại
              </button>
              <button
                type="button"
                disabled={authOtpSent}
                onClick={() => {
                  setAuthMethod('EMAIL');
                  setAuthOtpSent(false);
                  setAuthError('');
                }}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition ${
                  authMethod === 'EMAIL' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-500'
                }`}
              >
                <Mail className="w-3.5 h-3.5" /> Email
              </button>
            </div>

            {!authOtpSent ? (
              <div className="space-y-2.5">
                {authMode === 'REGISTER' && (
                  <>
                    <input
                      type="text"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="Họ và tên"
                      className={inputCls}
                    />
                    {(authRole === 'PARTNER' || authRole === 'PLACE') && (
                      <>
                        <input
                          type="text"
                          value={authCompany}
                          onChange={(e) => setAuthCompany(e.target.value)}
                          placeholder={authRole === 'PLACE' ? 'Tên địa điểm / đơn vị kinh doanh' : 'Tên đơn vị vận tải (VD: Nhà xe Hưng Thịnh)'}
                          className={inputCls}
                        />
                        <input
                          type="text"
                          value={authTaxCode}
                          onChange={(e) => setAuthTaxCode(e.target.value)}
                          placeholder={authRole === 'PLACE' ? 'Mã số thuế (nếu có)' : 'Mã số thuế (10 hoặc 13 số)'}
                          className={inputCls}
                        />
                        <p className="text-[10px] text-slate-500">
                          Sau khi đăng ký, nhà xe cần nộp Giấy phép kinh doanh vận tải & nạp ví ký quỹ để được nhận chuyến.
                        </p>
                      </>
                    )}
                  </>
                )}

                {authMethod === 'PHONE' ? (
                  <input
                    type="tel"
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    placeholder="Số điện thoại (VD: 0912 345 678)"
                    className={inputCls}
                  />
                ) : (
                  <>
                    <input
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="Địa chỉ Email (VD: minh.nguyen@gmail.com)"
                      className={inputCls}
                    />
                    <input
                      type="password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                      className={inputCls}
                    />
                  </>
                )}

                {authMode === 'REGISTER' && (
                  <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={authAgree}
                      onChange={(e) => setAuthAgree(e.target.checked)}
                      className="mt-0.5 rounded"
                    />
                    <span>Tôi đồng ý Điều khoản sử dụng, Chính sách ký quỹ & Chính sách hủy chuyến của sàn.</span>
                  </label>
                )}

                <button
                  type="button"
                  onClick={handleSendOtp}
                  className="w-full py-3 bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-700 hover:to-cyan-700 text-white text-sm font-black rounded-xl shadow-lg shadow-sky-600/20 transition"
                >
                  {authMethod === 'PHONE'
                    ? 'Nhận mã OTP qua SĐT'
                    : authMode === 'REGISTER'
                    ? 'Đăng ký bằng Email'
                    : 'Đăng nhập bằng Email'}
                </button>

                {/* Đăng nhập / Đăng ký nhanh qua Google & Apple ID */}
                <div className="relative py-1 flex items-center justify-center">
                  <div className="border-t border-slate-200 w-full" />
                  <span className="bg-white px-2.5 text-[10px] font-bold text-slate-400 uppercase shrink-0">
                    Hoặc {authMode === 'REGISTER' ? 'đăng ký' : 'tiếp tục'} với
                  </span>
                  <div className="border-t border-slate-200 w-full" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleSocialAuth('Google')}
                    className="py-2.5 px-3 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-xs font-black text-slate-800 flex items-center justify-center gap-2 shadow-2xs"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#EA4335"
                        d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.6 2.8C6.1 7.2 8.8 5 12 5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M23.5 12.3c0-.8-.1-1.7-.2-2.5H12v4.8h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.2 14.8c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L1.6 7.4C.6 9.4 0 11.6 0 14s.6 4.6 1.6 6.6l3.6-2.8z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.2 0-5.9-2.2-6.8-5.1l-3.6 2.8C3.5 21.4 7.4 24 12 24z"
                      />
                    </svg>
                    <span>Google</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSocialAuth('Apple')}
                    className="py-2.5 px-3 bg-slate-950 hover:bg-slate-900 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-2xs"
                  >
                    <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                    </svg>
                    <span>Apple</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-600">
                  Mã OTP đã gửi tới <strong>{normalizePhone(authPhone)}</strong>. Mã demo: <strong>123456</strong>
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={authOtp}
                  onChange={(e) => setAuthOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="Nhập 6 số OTP"
                  className={`${inputCls} text-center tracking-[0.5em] font-black text-lg`}
                />
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black rounded-xl flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-4 h-4" />
                  {authMode === 'REGISTER' ? 'Xác nhận & tạo tài khoản' : 'Xác nhận đăng nhập'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthOtpSent(false);
                    setAuthError('');
                  }}
                  className="w-full text-xs font-bold text-slate-500 hover:underline"
                >
                  Đổi số điện thoại
                </button>
              </div>
            )}

            {authError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-lg px-3 py-2">
                {authError}
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">Khám phá bản dùng thử • không cần OTP</div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleQuickDemo('CUSTOMER')}
                className="py-2.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl shadow-md shadow-sky-950/20 transition"
              >
                Demo Khách hàng
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('PARTNER')}
                className="py-2.5 bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold rounded-xl shadow-md shadow-sky-950/20 transition"
              >
                Demo Nhà xe
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('PLACE')}
                className="py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md shadow-sky-950/20 transition"
              >
                Demo Địa điểm
              </button>
            </div>
          </div>
        </div>
        {faceScan && faceScan.purpose === 'LOGIN' && (
          <FaceScanModal title="Quét mặt để đăng nhập" onSuccess={handleFaceScanSuccess} onCancel={() => setFaceScan(null)} />
        )}
      </div>
    );
  }

  const biometricOfferEl = biometricOffer ? (
    <div className="fixed inset-0 z-[75] bg-black/70 flex items-end justify-center">
      <div className="bg-white w-full max-w-md rounded-t-3xl p-5 space-y-3 text-center">
        <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center">
          <Lock className="w-8 h-8 text-emerald-700" />
        </div>
        <h3 className="text-base font-black text-slate-900">Bật đăng nhập nhanh bằng Face ID?</h3>
        <p className="text-xs text-slate-500">
          Lưu tài khoản <strong>{biometricOffer.name}</strong> trên máy này. Lần sau chỉ cần quét mặt (hoặc vân tay) là vào app, không cần nhập OTP.
        </p>
        <button
          type="button"
          onClick={() => handleEnableBiometric(biometricOffer)}
          className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl"
        >
          Bật Face ID & lưu tài khoản
        </button>
        <button type="button" onClick={() => setBiometricOffer(null)} className="w-full py-2 text-xs font-bold text-slate-500">
          Để sau
        </button>
      </div>
    </div>
  ) : null;

  const enrollScanEl =
    faceScan && faceScan.purpose === 'ENROLL' ? (
      <FaceScanModal title="Quét mặt để đăng ký" onSuccess={handleFaceScanSuccess} onCancel={() => setFaceScan(null)} />
    ) : null;

  if (currentUser.role === 'PLACE') {
    return (
      <>
        <PlacePartnerScreen
          user={currentUser}
          places={places}
          setPlaces={setPlaces}
          placeStops={inTripAddons.filter((a) => a.placeId)}
          onLogout={handleLogout}
          toast={toastMsg}
        />
        {biometricOfferEl}
        {enrollScanEl}
      </>
    );
  }

  return (
    <div className="travel-shell min-h-screen bg-slate-950 text-slate-100 font-sans pb-28">
      {/* HEADER CHUYỂN ĐỔI VAI TRÒ */}
      <header className="travel-header relative z-30 overflow-hidden bg-slate-950 px-4 pb-3 pt-3 text-white">
        <AppHeaderSlideshow />
        <div className="relative z-10 mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {canGoBack && <BackButton onClick={handleBack} />}
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-slate-900/80">
              <img src="/travel-car-mark.png" alt="" className="h-8 w-8 object-contain" />
            </div>
            <div>
              <h1 className="text-base font-black tracking-[0.08em] text-white leading-none">TRAVEL CAR</h1>
              <span className="text-[10px] text-slate-300">Đặt xe cho mọi hành trình</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/70 py-1 pl-2 pr-1">
              <UserCircle className="w-4 h-4 text-cyan-300 shrink-0" />
              <div className="leading-tight max-w-[140px]">
                <div className="text-[11px] font-bold text-white truncate">{currentUser.name}</div>
                <div className="text-[9px] text-slate-300 truncate">
                  {currentUser.role === 'PARTNER' ? currentUser.companyName || 'Nhà xe' : 'Khách hàng'} • {currentUser.phone}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Đăng xuất"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-900/60 text-slate-300 hover:text-red-200"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
            {currentUser.isDemo && (
              <div className="flex rounded-xl border border-white/15 bg-slate-900/70 p-1">
                <button
                  type="button"
                  onClick={() => setActiveAppRole('CUSTOMER')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    activeAppRole === 'CUSTOMER' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  App Khách Hàng
                </button>
                <button
                  type="button"
                  onClick={() => setActiveAppRole('PARTNER')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    activeAppRole === 'PARTNER' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  App Nhà Xe & Tài Xế
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* THANH RADAR THỜI TIẾT THU GỌN TRÊN CÙNG */}
      <div
        className={`travel-radar border-b transition-colors ${
          autoRadar.level === 'DANGER'
            ? 'bg-red-50 text-red-800 border-red-100'
            : autoRadar.level === 'WARNING'
            ? 'bg-amber-50 text-amber-900 border-amber-100'
            : 'bg-slate-900 text-sky-100 border-slate-800'
        }`}
      >
        <div className="max-w-5xl mx-auto px-4 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CloudRain className="w-4 h-4 shrink-0" />
              <span className="text-xs font-bold truncate">{autoRadar.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setWeatherExpanded((prev) => !prev)}
              className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[11px] font-bold"
            >
              <span>{weatherExpanded ? 'Thu gọn' : 'Chi tiết'}</span>
              {weatherExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {weatherExpanded && (
            <div className="mt-2 pt-2 border-t border-current/10 text-xs space-y-2">
              <p className="opacity-95">{autoRadar.detail}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-black/5 p-2 rounded-lg">
                <span>
                  Điểm trú ẩn / trạm dừng an toàn gần nhất: <strong>{autoRadar.safeShelter}</strong>
                </span>
                {autoRadar.allowFreeCancel && tripStatus !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => {
                      setTripStatus('CANCELLED');
                      setBids((prev) => prev.map((b) => (b.status === 'SELECTED' ? { ...b, status: 'CANCELLED_REFUND' } : b)));
                      setCancelInfo({
                        by: 'WEATHER',
                        reason: 'Thiên tai: radar thời tiết báo cấp Đỏ cắt đứt lộ trình',
                        refundPct: 100,
                        refundAmount: (bids.find((b) => b.status === 'SELECTED') || {}).depositRequired || 0,
                        keptAmount: 0,
                        tripCode: tripForm.tripCode,
                        at: new Date().toLocaleString('vi-VN'),
                      });
                      setSuccessBid(null);
                      notify('Đã kích hoạt Hủy / Bảo lưu chuyến do thiên tai (Miễn phạt 100%, hoàn đủ cọc)!');
                    }}
                    className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white rounded-md font-bold text-[11px]"
                  >
                    Hủy / Bảo lưu do thiên tai (Miễn phạt 100%)
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* THÔNG BÁO TOAST */}
      {toastMsg && (
        <div className="max-w-5xl mx-auto px-4 mt-3">
          <div className="bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg flex items-center justify-between border border-sky-500/40">
            <span>{toastMsg}</span>
            <button type="button" onClick={() => setToastMsg('')}>
              <X className="w-4 h-4 text-slate-400" />
            </button>
          </div>
        </div>
      )}

      <main className="travel-content max-w-5xl mx-auto px-4 mt-5 space-y-5">
        {bottomTab === 'FLEET' && activeAppRole === 'PARTNER' ? (
          /* ================= TAB GARA & TÀI XẾ ================= */
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Car className="w-5 h-5 text-orange-600" />
                Gara & Tài xế
              </h2>
              {garageView !== 'CALENDAR' && (
                <button
                  type="button"
                  onClick={() => (garageView === 'DRIVERS' ? openDriverSheet('ADD') : openVehicleSheet('ADD'))}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-lg flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {garageView === 'DRIVERS' ? 'Thêm tài xế' : 'Thêm xe'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Sẵn sàng', value: fleetStats.ready, cls: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
                { label: 'Đang chạy', value: fleetStats.onTrip, cls: 'bg-amber-50 border-amber-200 text-amber-700' },
                { label: 'Bảo dưỡng', value: fleetStats.maint, cls: 'bg-slate-100 border-slate-200 text-slate-600' },
                { label: 'Khóa giấy tờ', value: fleetStats.locked, cls: 'bg-red-50 border-red-200 text-red-700' },
              ].map((c) => (
                <div key={c.label} className={`rounded-xl border p-2 ${c.cls}`}>
                  <div className="text-lg font-black leading-none">{c.value}</div>
                  <div className="text-[10px] font-bold mt-1">{c.label}</div>
                </div>
              ))}
            </div>

            {fleetStats.locked > 0 && (
              <div className="flex items-start gap-2 bg-red-50 border border-red-300 rounded-xl p-3 text-xs text-red-900">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>
                  <strong>{fleetStats.locked} xe bị khóa đấu thầu</strong> vì giấy tờ hết hạn hoặc chưa khai báo. Bấm "Sửa" để cập nhật
                  hạn mới — xe sẽ tự mở khóa.
                </span>
              </div>
            )}

            <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-black">
              {[
                { id: 'VEHICLES', label: `Xe (${partnerFleet.length})` },
                { id: 'DRIVERS', label: `Tài xế (${partnerDrivers.length})` },
                { id: 'CALENDAR', label: 'Lịch xe' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setGarageView(t.id)}
                  className={`py-2 rounded-lg ${garageView === t.id ? 'bg-orange-600 text-white' : 'text-slate-600'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {garageView === 'VEHICLES' && (
              <div className="space-y-2.5">
                {partnerFleet.map((veh) => {
                  const lock = getLockReason(veh);
                  const isHeld = !!wonBooking && veh.licensePlate === wonBooking.plate;
                  const askDelete = confirmDelete && confirmDelete.kind === 'VEH' && confirmDelete.id === veh.id;
                  return (
                    <div
                      key={veh.id}
                      className={`bg-white rounded-2xl border p-3 space-y-2 shadow-xs ${
                        lock && veh.status === 'AVAILABLE' ? 'border-red-300' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex gap-2.5">
                        <img
                          src={veh.exteriorPhoto}
                          alt={veh.brandModel}
                          className="w-16 h-14 rounded-lg object-cover shrink-0 border border-slate-200"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-black text-slate-900 truncate">{veh.brandModel}</span>
                            <span
                              className={`text-[9px] font-black px-1.5 py-0.5 rounded shrink-0 ${
                                veh.status === 'AVAILABLE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : veh.status === 'ON_TRIP'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {VEHICLE_STATUS_LABEL[veh.status]}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <span className="font-mono font-black bg-amber-100 text-amber-950 px-1.5 rounded border border-amber-300">
                              {veh.licensePlate}
                            </span>
                            <span className="font-bold text-blue-700">Đời {veh.manufactureYear}</span>
                            <span className="text-slate-500">• {veh.seats} chỗ</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                            <BrandBadge model={veh.brandModel} size={18} />
                            <span className="truncate">TX {veh.driverAssigned || 'Chưa gán'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {veh.docs ? (
                          Object.keys(DOC_LABELS).map((k) => {
                            const d = daysUntil(veh.docs[k]);
                            const cls = d < 0 ? 'bg-red-100 text-red-800' : d <= DOC_SOON_DAYS ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800';
                            return (
                              <span key={k} className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${cls}`}>
                                {DOC_LABELS[k]}: {formatDateVi(veh.docs[k])} ({d < 0 ? 'hết hạn' : `còn ${d} ngày`})
                              </span>
                            );
                          })
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-800">Chưa khai báo giấy tờ</span>
                        )}
                      </div>

                      {isHeld && (
                        <div className="text-[11px] font-black text-orange-700 bg-orange-50 border border-orange-200 rounded-lg px-2.5 py-1.5">
                          Đang giữ chuyến {wonBooking.code} ({formatDateVi(wonBooking.start)} → {formatDateVi(wonBooking.end)})
                        </div>
                      )}
                      {lock && veh.status === 'AVAILABLE' && (
                        <div className="text-[11px] font-black text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                          Không thể đấu thầu: {lock}
                        </div>
                      )}

                      {askDelete ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className="py-2 bg-slate-100 text-slate-700 text-xs font-black rounded-lg"
                          >
                            Giữ lại
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteVehicle(veh)}
                            className="py-2 bg-red-600 text-white text-xs font-black rounded-lg"
                          >
                            Xác nhận xóa
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => openVehicleSheet('EDIT', veh)}
                            className="py-2 border border-sky-300 text-sky-800 text-xs font-black rounded-lg"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            disabled={veh.status === 'ON_TRIP'}
                            onClick={() => handleToggleMaintenance(veh)}
                            className="py-2 border border-slate-300 text-slate-700 text-xs font-black rounded-lg disabled:opacity-40"
                          >
                            {veh.status === 'MAINTENANCE' ? 'Mở lại' : 'Bảo dưỡng'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'VEH', id: veh.id })}
                            className="py-2 border border-red-300 text-red-700 text-xs font-black rounded-lg"
                          >
                            Xóa
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {garageView === 'DRIVERS' && (
              <div className="space-y-2.5">
                {partnerDrivers.map((drv) => {
                  const assigned = partnerFleet.filter((v) => v.driverId === drv.id);
                  const d = daysUntil(drv.licenseExpiry);
                  const askDelete = confirmDelete && confirmDelete.kind === 'DRV' && confirmDelete.id === drv.id;
                  return (
                    <div key={drv.id} className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2 shadow-xs">
                      <div className="flex items-center gap-3">
                        <DriverAvatar name={drv.name} size={46} />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-black text-slate-900 truncate">{drv.name}</div>
                          <a
                            href={`tel:${drv.phone}`}
                            className="text-[11px] font-bold text-sky-700 inline-flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" /> {drv.phone}
                          </a>
                          <div className="text-[11px] text-slate-500 truncate">
                            {assigned.length
                              ? `Đang lái ${assigned.length}/3 xe: ${assigned.map((v) => v.licensePlate).join(', ')}`
                              : 'Chưa gán xe'}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-black px-2 py-1 rounded-full shrink-0 ${
                            d < 0 ? 'bg-red-100 text-red-800' : d <= DOC_SOON_DAYS ? 'bg-amber-100 text-amber-900' : 'bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          Bằng {drv.licenseClass} • {d < 0 ? 'hết hạn' : `còn ${d} ngày`}
                        </span>
                      </div>
                      {d < 0 && (
                        <div className="text-[11px] font-black text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                          Bằng lái hết hạn {formatDateVi(drv.licenseExpiry)} — không thể gán cho xe.
                        </div>
                      )}
                      {askDelete ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(null)}
                            className="py-2 bg-slate-100 text-slate-700 text-xs font-black rounded-lg"
                          >
                            Giữ lại
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDriver(drv)}
                            className="py-2 bg-red-600 text-white text-xs font-black rounded-lg"
                          >
                            Xác nhận xóa
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => openDriverSheet('EDIT', drv)}
                            className="py-2 border border-sky-300 text-sky-800 text-xs font-black rounded-lg"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'DRV', id: drv.id })}
                            className="py-2 border border-red-300 text-red-700 text-xs font-black rounded-lg"
                          >
                            Xóa
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {garageView === 'CALENDAR' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <button
                    type="button"
                    onClick={() => setFleetCalStart((p) => addDaysToDateStr(p, -7))}
                    className="px-2 py-0.5 bg-white border border-slate-300 rounded hover:bg-slate-100"
                  >
                    ‹ Tuần trước
                  </button>
                  <span>
                    {formatDateVi(fleetCalDays[0])} → {formatDateVi(fleetCalDays[6])}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFleetCalStart((p) => addDaysToDateStr(p, 7))}
                    className="px-2 py-0.5 bg-white border border-slate-300 rounded hover:bg-slate-100"
                  >
                    Tuần sau ›
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <div className="min-w-[560px] space-y-1">
                    <div className="grid gap-1" style={{ gridTemplateColumns: '120px repeat(7, 1fr)' }}>
                      <div />
                      {fleetCalDays.map((dStr) => (
                        <div key={dStr} className="text-center text-[10px] font-black text-slate-600">
                          {dStr.split('-')[2]}/{dStr.split('-')[1]}
                          <div className="font-semibold text-slate-400">{getDayOfWeekVi(dStr).replace('Thứ ', 'T')}</div>
                        </div>
                      ))}
                    </div>
                    {partnerFleet.map((veh) => {
                      const lock = getLockReason(veh);
                      return (
                        <div key={veh.id} className="grid gap-1 items-center" style={{ gridTemplateColumns: '120px repeat(7, 1fr)' }}>
                          <div className="min-w-0">
                            <div className="text-[10px] font-mono font-black text-slate-900 truncate">{veh.licensePlate}</div>
                            <div className="text-[9px] text-slate-500 truncate">
                              {veh.seats} chỗ • {VEHICLE_STATUS_LABEL[veh.status]}
                            </div>
                          </div>
                          {fleetCalDays.map((dStr) => {
                            const booked = wonBooking && veh.licensePlate === wonBooking.plate && dStr >= wonBooking.start && dStr <= wonBooking.end;
                            let cls = 'bg-emerald-50 text-emerald-700';
                            let label = 'Rảnh';
                            if (booked) {
                              cls = 'bg-orange-500 text-white';
                              label = 'Chuyến';
                            } else if (veh.status === 'MAINTENANCE') {
                              cls = 'bg-slate-200 text-slate-600';
                              label = 'BD';
                            } else if (veh.status === 'ON_TRIP') {
                              cls = 'bg-amber-100 text-amber-800';
                              label = 'Chạy';
                            } else if (lock) {
                              cls = 'bg-red-100 text-red-700';
                              label = 'Khóa';
                            }
                            return (
                              <div
                                key={dStr}
                                title={booked ? `Chuyến ${wonBooking.code}` : lock || 'Rảnh'}
                                className={`text-center text-[9px] font-black rounded py-1.5 ${cls}`}
                              >
                                {label}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-[10px] font-bold text-slate-600">
                  <span className="px-2 py-0.5 rounded bg-orange-500 text-white">Chuyến đã nhận</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">Rảnh</span>
                  <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-600">Bảo dưỡng</span>
                  <span className="px-2 py-0.5 rounded bg-red-100 text-red-700">Khóa giấy tờ</span>
                </div>
                <p className="text-[10px] text-slate-500">
                  Xe đã giữ chuyến sẽ không hiện trong danh sách chọn xe của các chuyến trùng ngày.
                </p>
              </div>
            )}
          </section>
        ) : bottomTab === 'ACTIVITY' && activeAppRole === 'PARTNER' ? (
          /* ================= TAB ĐANG CHẠY & CHUYẾN CỦA NHÀ XE ================= */
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Navigation className="w-5 h-5 text-orange-600" />
                Chuyến của tôi
              </h2>
              <span className="text-xs font-bold text-slate-500">{currentUser.companyName || 'Nhà xe đối tác'}</span>
            </div>

            {(approvedPlaceStops.length > 0 || placeVisits.length > 0) && (
              <div className="bg-white rounded-2xl border-2 border-emerald-400 p-3.5 space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-black uppercase text-emerald-800">Điểm ghé đối tác</div>
                  <div className="text-xs font-black text-emerald-700">Thu nhập thêm: +{formatVND(placeBonusTotal)}</div>
                </div>
                {approvedPlaceStops.map((st) => {
                  const pl = places.find((p) => p.id === st.placeId);
                  return (
                    <div key={st.id} className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black text-slate-900 truncate">{st.name}</span>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-emerald-800 shrink-0">
                          {st.navStatus === 'ARRIVED' ? 'Đã ghé' : st.navStatus === 'NAVIGATING' ? 'Đang chỉ đường' : 'Chờ bạn xác nhận'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        +{st.detourKm}km • dừng ~{st.waitHours}h • khách dự kiến chi {formatVND(st.estSpend || 0)}
                      </div>
                      <div className="text-[11px] font-bold text-emerald-800">
                        Hoa hồng chia cho bạn: +{formatVND(st.driverShare || 0)}
                      </div>
                      {pl && pl.services.length > 0 && (
                        <div className="text-[10px] text-slate-500 truncate">Dịch vụ: {pl.services.slice(0, 4).join(' • ')}</div>
                      )}
                      {st.navStatus === 'IDLE' && (
                        <button
                          type="button"
                          onClick={() => handleConfirmPlaceNav(st)}
                          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-lg"
                        >
                          Xác nhận & chỉ đường vào địa điểm
                        </button>
                      )}
                      {st.navStatus === 'NAVIGATING' && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setNavStopId(st.id)}
                            className="py-2.5 bg-sky-600 text-white text-xs font-black rounded-lg"
                          >
                            Mở bản đồ
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArrivedAtPlace(st)}
                            className="py-2.5 bg-emerald-600 text-white text-xs font-black rounded-lg"
                          >
                            Đã đến nơi
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {placeVisits.length > 0 && (
                  <div className="text-[11px] text-slate-500">
                    Đã ghé {placeVisits.length} điểm đối tác trong chuyến này.
                  </div>
                )}
              </div>
            )}

            {isWinner ? (
              <div className="bg-white rounded-2xl border-2 border-emerald-500 p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full">
                    {TRIP_STATUS_LABEL[tripStatus]} • {tripForm.tripCode}
                  </span>
                  <span className="text-sm font-black text-orange-600">
                    {formatVND(myBid.totalPrice + approvedAddonsTotal)}
                  </span>
                </div>
                <div>
                  <div className="text-sm font-black text-slate-900">
                    {(pickupPoints[0] && pickupPoints[0].name.split(',')[0]) || 'Điểm đón'} → {tripForm.destination.shortName}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Đón {tripForm.pickupTime} ngày {formatDateVi(tripForm.startDate)} • Trả chậm nhất {DROPOFF_LIMIT} ngày{' '}
                    {formatDateVi(tripForm.endDate)}
                  </div>
                  <div className="text-xs text-slate-500">
                    {myBid.vehicleModel} • BS <strong>{myBid.licensePlateFull}</strong> • TX {myBid.driverName}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-xs">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
                    <div className="text-[10px] text-slate-500">Khách đã cọc</div>
                    <div className="font-black text-slate-900">{formatVND(myBid.depositRequired)}</div>
                  </div>
                  <div className="bg-orange-50 border border-orange-200 rounded-xl p-2">
                    <div className="text-[10px] text-orange-700">Thu nốt lúc trả khách</div>
                    <div className="font-black text-orange-700">
                      {formatVND(Math.max(0, myBid.totalPrice + approvedAddonsTotal - myBid.depositRequired))}
                    </div>
                  </div>
                </div>
                {pickupPoints[0] && (
                  <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500">
                        Liên hệ điểm đón • {pickupPoints.filter((p) => p.pickedUp).length}/{pickupPoints.length} điểm đã đón
                      </div>
                      <div className="font-black text-slate-900 truncate">{pickupPoints[0].contactName}</div>
                    </div>
                    <a
                      href={`tel:${String(pickupPoints[0].contactPhone).replace(/[^\d+]/g, '')}`}
                      className="shrink-0 flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white font-black rounded-lg"
                    >
                      <Phone className="w-3.5 h-3.5" /> Gọi
                    </a>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBottomTab('HOME');
                      setPartnerFocus('REAL');
                    }}
                    className="py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-black rounded-xl"
                  >
                    Mở bản đồ & hành trình
                  </button>
                  <button
                    type="button"
                    onClick={() => setContractModalOpen(true)}
                    className="py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black rounded-xl flex items-center justify-center gap-1"
                  >
                    <Receipt className="w-3.5 h-3.5 text-sky-400" />
                    Hợp đồng PDF
                  </button>
                </div>
              </div>
            ) : myBid && tripStatus === 'OPEN_FOR_BIDS' ? (
              <div className="bg-white rounded-2xl border border-emerald-300 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-sm font-black text-emerald-800">
                  <CheckCircle2 className="w-5 h-5" /> Đã báo giá — chờ khách chọn
                </div>
                <div className="text-xs text-slate-600">
                  Chuyến {tripForm.tripCode}: <strong>{formatVND(myBid.totalPrice)}</strong> • {myBid.vehicleModel} • BS{' '}
                  {myBid.licensePlateFull}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBottomTab('HOME');
                    setPartnerFocus('REAL');
                  }}
                  className="px-3 py-2 border border-emerald-400 text-emerald-800 text-xs font-bold rounded-lg"
                >
                  Xem / sửa báo giá
                </button>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center space-y-2">
                <p className="text-xs text-slate-500">Bạn chưa nhận chuyến nào đang chạy.</p>
                <button
                  type="button"
                  onClick={() => setBottomTab('HOME')}
                  className="px-4 py-2 bg-orange-600 text-white text-xs font-black rounded-xl"
                >
                  Xem chuyến đang tìm xe
                </button>
              </div>
            )}

            {Object.keys(mockBids).length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-black uppercase text-slate-500 px-1">Đã báo giá, chờ khách chọn</div>
                {Object.entries(mockBids).map(([jobId, price]) => {
                  const j = MOCK_OPEN_JOBS.find((x) => x.id === jobId);
                  if (!j) return null;
                  return (
                    <div
                      key={jobId}
                      className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-black text-slate-900 truncate">
                          {j.pickupName} → {j.destName}
                        </div>
                        <div className="text-slate-500">
                          Đón {j.time} ngày {formatDateVi(j.startDate)}
                        </div>
                      </div>
                      <div className="font-black text-orange-600 shrink-0">{formatVND(price)}</div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-black uppercase text-slate-500 px-1">Chuyến đã chạy xong</div>
              {PARTNER_TRIP_HISTORY.map((h) => (
                <div
                  key={h.code}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black bg-slate-100 text-slate-700 px-2 py-0.5 rounded">{h.code}</span>
                      <span className="text-[10px] font-bold text-emerald-700">✓ Hoàn thành</span>
                    </div>
                    <div className="text-xs font-black text-slate-900 truncate">{h.route}</div>
                    <div className="text-[11px] text-slate-500">
                      {h.date} • {h.vehicle}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] text-slate-400">Giá trị chuyến</div>
                    <div className="text-xs font-black text-slate-900">{formatVND(h.value)}</div>
                    <div className="text-[11px] font-black text-amber-600">{'★'.repeat(h.stars)}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : bottomTab === 'ACTIVITY' ? (
          /* ================= TAB HOẠT ĐỘNG (CHUYẾN HIỆN TẠI & LỊCH SỬ) ================= */
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Clock className="w-5 h-5 text-sky-600" />
                Hoạt động & Lịch sử chuyến đi
              </h2>
              <span className="text-xs font-bold text-slate-500">
                {activeAppRole === 'CUSTOMER' ? 'Khách hàng' : 'Nhà xe đối tác'}
              </span>
            </div>

            {isBookedTrip ? (
              <div className="bg-white rounded-2xl border-2 border-emerald-500 p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full">
                    {TRIP_STATUS_LABEL[tripStatus]} • {tripForm.tripCode}
                  </span>
                  <span className="text-sm font-black text-orange-600">
                    {formatVND(selectedBid.totalPrice + approvedAddonsTotal)}
                  </span>
                </div>
                <div>
                  <div className="text-sm font-black text-slate-900">
                    {pickupPoints[0]?.name.split(',')[0]} → {tripForm.destination.shortName}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {formatDateVi(tripForm.startDate)} ({tripForm.pickupTime}) • {selectedBid.vehicleModel} • BS{' '}
                    <strong>{selectedBid.licensePlateFull}</strong>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setBottomTab('HOME')}
                    className="py-2.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-black rounded-xl"
                  >
                    Theo dõi GPS trực tiếp
                  </button>
                  <button
                    type="button"
                    onClick={() => setContractModalOpen(true)}
                    className="py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black rounded-xl flex items-center justify-center gap-1"
                  >
                    <Receipt className="w-3.5 h-3.5 text-sky-400" />
                    Hợp đồng PDF
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center space-y-2">
                <p className="text-xs text-slate-500">
                  {broadcastAt
                    ? `Chuyến ${tripForm.tripCode} đang mở đấu thầu (${visibleBids.length} báo giá).`
                    : 'Bạn chưa có chuyến đi nào đang chạy.'}
                </p>
                <button
                  type="button"
                  onClick={() => setBottomTab('HOME')}
                  className="px-4 py-2 bg-sky-600 text-white text-xs font-black rounded-xl"
                >
                  Về Trang chủ đặt / nhận xe
                </button>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-black uppercase text-slate-500 px-1">Chuyến đã hoàn thành trước đây</div>
              {[
                {
                  code: 'TC-739104',
                  route: 'Nhà hát Lớn Hà Nội → Tràng An, Ninh Bình',
                  date: '12/11/2026 • Khứ hồi 1 ngày',
                  vehicle: 'Thaco Town 29 chỗ • BS 29B-889.45',
                  price: '4.600.000đ',
                },
                {
                  code: 'TC-692418',
                  route: 'Sân bay Nội Bài → Bãi Cháy, Hạ Long',
                  date: '25/10/2026 • Khứ hồi 2 ngày',
                  vehicle: 'Hyundai Solati 16 chỗ • BS 29B-719.34',
                  price: '5.200.000đ',
                },
              ].map((hist) => (
                <div
                  key={hist.code}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                        {hist.code}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700">✓ Hoàn thành</span>
                    </div>
                    <div className="text-xs font-black text-slate-900 truncate">{hist.route}</div>
                    <div className="text-[11px] text-slate-500">{hist.date} • {hist.vehicle}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-slate-900">{hist.price}</div>
                    <button
                      type="button"
                      onClick={() => {
                        setBottomTab('HOME');
                        notify(`Đã nạp lại lộ trình mẫu từ chuyến ${hist.code}!`);
                      }}
                      className="text-[11px] font-bold text-sky-600 hover:underline mt-0.5"
                    >
                      Đặt lại
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : bottomTab === 'NOTIFICATIONS' ? (
          /* ================= TAB THÔNG BÁO ================= */
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Bell className="w-5 h-5 text-sky-600" />
                Thông báo ({unreadNotifCount} chưa đọc)
              </h2>
              {unreadNotifCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setActiveNotifications((prev) => prev.map((item) => ({ ...item, unread: false })))
                  }
                  className="text-xs font-bold text-sky-700 hover:underline"
                >
                  Đánh dấu đã đọc tất cả
                </button>
              )}
            </div>

            <div className="space-y-2">
              {activeNotifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setActiveNotifications((prev) =>
                      prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n))
                    )
                  }
                  className={`w-full text-left rounded-2xl border p-3.5 transition flex items-start gap-3 ${
                    item.unread
                      ? 'bg-sky-50/80 border-sky-200 shadow-xs'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      item.unread ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-900 truncate">{item.title}</span>
                      {item.unread && <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                    <div className="text-[10px] text-slate-400 pt-0.5">{item.time}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : bottomTab === 'PROFILE' ? (
          /* ================= TAB CÁ NHÂN (QUẢN LÝ TÀI KHOẢN & THÔNG TIN THANH TOÁN) ================= */
          <section className="space-y-3.5">
            {/* Thẻ định danh người dùng */}
            <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-400 shrink-0">
                  <User className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-black truncate">
                    {activeAppRole === 'CUSTOMER' ? customerProfileForm.fullName : currentUser.name}
                  </h2>
                  <p className="text-xs text-slate-300 truncate">
                    {activeAppRole === 'CUSTOMER' ? customerProfileForm.phone : currentUser.phone} •{' '}
                    {activeAppRole === 'CUSTOMER' ? customerProfileForm.email : currentUser.email || 'Đối tác Nhà xe'}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span className="text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full">
                      ✓ Đã xác thực danh tính
                    </span>
                    {currentUser.provider && (
                      <span className="text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40 px-2 py-0.5 rounded-full">
                        Đăng nhập qua {currentUser.provider}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-black rounded-xl shrink-0 flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" /> Đăng xuất
              </button>
            </div>

            {/* Chuyển nhanh giao diện Khách hàng / Nhà xe nếu là tài khoản Demo */}
            {currentUser.isDemo && (
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black text-slate-900">Vai trò trải nghiệm</div>
                  <div className="text-[11px] text-slate-500">
                    Đang xem giao diện {activeAppRole === 'CUSTOMER' ? 'Khách hàng' : 'Nhà xe & Tài xế'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextRole = activeAppRole === 'CUSTOMER' ? 'PARTNER' : 'CUSTOMER';
                    setActiveAppRole(nextRole);
                    setProfileSection('OVERVIEW');
                    setBottomTab('HOME');
                  }}
                  className="px-3 py-2 bg-sky-600 text-white text-xs font-black rounded-xl"
                >
                  Đổi sang {activeAppRole === 'CUSTOMER' ? 'App Nhà xe' : 'App Khách hàng'}
                </button>
              </div>
            )}

            {activeAppRole === 'CUSTOMER' ? (
              profileSection === 'OVERVIEW' ? (
                /* MENU CHÍNH MỤC KHÁCH HÀNG: QUẢN LÝ TÀI KHOẢN & THÔNG TIN THANH TOÁN */
                <div className="space-y-3.5">
                  {/* Tóm tắt nhanh Ví TRAVEL CAR */}
                  <div className="bg-gradient-to-r from-sky-600 to-cyan-600 text-white rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs">
                    <div>
                      <div className="text-[11px] font-bold text-sky-100 uppercase">Số dư Ví TRAVEL CAR</div>
                      <div className="text-2xl font-black mt-0.5">{formatVND(walletBalance)}</div>
                      <div className="text-[11px] text-sky-100 mt-0.5">
                        Dùng đặt cọc nhanh 1 chạm & nhận tiền hoàn cọc tức thì
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setProfileSection('WALLET')}
                      className="px-3.5 py-2 bg-white text-sky-800 font-black text-xs rounded-xl shadow-xs shrink-0"
                    >
                      Quản lý Ví
                    </button>
                  </div>

                  {/* NHÓM 1: QUẢN LÝ TÀI KHOẢN */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-black uppercase text-slate-500 px-1">Quản lý tài khoản</div>
                    <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setProfileSection('ACCOUNT_INFO')}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                            <UserCircle className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900">1. Thông tin cá nhân</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {customerProfileForm.fullName} • {customerProfileForm.phone} • MST doanh nghiệp
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setProfileSection('SECURITY')}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                            <Shield className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900">2. Bảo mật</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              Đổi mật khẩu, xác thực 2 lớp (2FA), liên kết Google & Apple ID
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    </div>
                  </div>

                  {/* NHÓM 2: THÔNG TIN THANH TOÁN */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-black uppercase text-slate-500 px-1">Thông tin thanh toán</div>
                    <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setProfileSection('WALLET')}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                            <Wallet className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900">1. Ví TRAVEL CAR</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              Số dư khả dụng: <strong className="text-emerald-700">{formatVND(walletBalance)}</strong>
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setProfileSection('PAYMENT_METHODS')}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                            <CreditCard className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900">2. Phương thức thanh toán</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {paymentMethods.length} phương thức đã thêm (bản dùng thử; chưa kết nối ngân hàng)
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setProfileSection('TRANSACTIONS')}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-orange-50 text-orange-700 flex items-center justify-center shrink-0">
                            <ArrowLeftRight className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900">3. Giao dịch</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              Lịch sử đặt cọc, nạp ví & hoàn tiền ({customerTransactions.length} giao dịch)
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    </div>
                  </div>

                  {/* Tiện ích bổ sung */}
                  <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedBid) {
                          setContractModalOpen(true);
                        } else {
                          notify('Bạn chưa có hợp đồng nào đang hiệu lực.');
                        }
                      }}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-900">Hợp đồng điện tử & Hóa đơn VAT</div>
                          <div className="text-[11px] text-slate-500 truncate">Xem lại và tải file PDF các hợp đồng đã ký</div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={() => notify('Đang kết nối tổng đài điều hành TRAVEL CAR 1900 6868...')}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                          <HelpCircle className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-900">Tổng đài hỗ trợ điều hành 24/7</div>
                          <div className="text-[11px] text-slate-500 truncate">Hotline xử lý sự cố lộ trình: 1900 6868</div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  </div>
                </div>
              ) : profileSection === 'ACCOUNT_INFO' ? (
                /* CHI TIẾT 1.1: THÔNG TIN CÁ NHÂN */
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <button
                      type="button"
                      onClick={() => setProfileSection('OVERVIEW')}
                      className="text-xs font-black text-sky-700 hover:underline"
                    >
                      ← Quay lại Cá nhân
                    </button>
                    <span className="text-xs font-black uppercase text-slate-800">Thông tin cá nhân</span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Họ và tên khách hàng</label>
                      <input
                        type="text"
                        value={customerProfileForm.fullName}
                        onChange={(e) =>
                          setCustomerProfileForm((p) => ({ ...p, fullName: e.target.value }))
                        }
                        className="w-full px-3 py-2.5 border border-slate-300 rounded-xl font-semibold"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Số điện thoại liên hệ</label>
                        <input
                          type="tel"
                          value={customerProfileForm.phone}
                          onChange={(e) =>
                            setCustomerProfileForm((p) => ({ ...p, phone: e.target.value }))
                          }
                          className="w-full px-3 py-2.5 border border-slate-300 rounded-xl font-semibold"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 block mb-1">Email nhận hợp đồng PDF</label>
                        <input
                          type="email"
                          value={customerProfileForm.email}
                          onChange={(e) =>
                            setCustomerProfileForm((p) => ({ ...p, email: e.target.value }))
                          }
                          className="w-full px-3 py-2.5 border border-slate-300 rounded-xl font-semibold"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Địa chỉ đón mặc định</label>
                      <input
                        type="text"
                        value={customerProfileForm.address}
                        onChange={(e) =>
                          setCustomerProfileForm((p) => ({ ...p, address: e.target.value }))
                        }
                        className="w-full px-3 py-2.5 border border-slate-300 rounded-xl font-semibold"
                      />
                    </div>
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="font-black text-slate-800 flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-sky-600" />
                        Thông tin xuất hóa đơn đỏ VAT (Doanh nghiệp / Cơ quan)
                      </div>
                      <input
                        type="text"
                        value={customerProfileForm.companyName}
                        onChange={(e) =>
                          setCustomerProfileForm((p) => ({ ...p, companyName: e.target.value }))
                        }
                        placeholder="Tên công ty xuất hóa đơn..."
                        className="w-full px-3 py-2.5 border border-slate-300 rounded-xl font-semibold"
                      />
                      <input
                        type="text"
                        value={customerProfileForm.taxCode}
                        onChange={(e) =>
                          setCustomerProfileForm((p) => ({ ...p, taxCode: e.target.value }))
                        }
                        placeholder="Mã số thuế doanh nghiệp..."
                        className="w-full px-3 py-2.5 border border-slate-300 rounded-xl font-mono font-bold"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentUser((prev) => ({
                          ...prev,
                          name: customerProfileForm.fullName,
                          phone: customerProfileForm.phone,
                          email: customerProfileForm.email,
                        }));
                        notify('Đã lưu cập nhật Thông tin cá nhân & Hóa đơn VAT!');
                        setProfileSection('OVERVIEW');
                      }}
                      className="w-full py-3 bg-sky-600 hover:bg-sky-700 text-white font-black rounded-xl"
                    >
                      Lưu thông tin cá nhân
                    </button>
                  </div>
                </div>
              ) : profileSection === 'SECURITY' ? (
                /* CHI TIẾT 1.2: BẢO MẬT TÀI KHOẢN */
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <button
                      type="button"
                      onClick={() => setProfileSection('OVERVIEW')}
                      className="text-xs font-black text-sky-700 hover:underline"
                    >
                      ← Quay lại Cá nhân
                    </button>
                    <span className="text-xs font-black uppercase text-slate-800">Bảo mật tài khoản</span>
                  </div>

                  {/* Xác thực 2 lớp & Sinh trắc học */}
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div>
                        <div className="font-black text-slate-900">Xác thực 2 lớp (OTP khi đặt cọc)</div>
                        <div className="text-[11px] text-slate-500">Bảo vệ ví & giao dịch cọc khỏi truy cập trái phép</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSecurityState((p) => ({ ...p, twoFactorEnabled: !p.twoFactorEnabled }));
                          notify('Đã cập nhật trạng thái Xác thực 2 lớp (2FA)!');
                        }}
                        className={`px-3 py-1.5 rounded-lg font-black text-[11px] ${
                          securityState.twoFactorEnabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {securityState.twoFactorEnabled ? 'Đang bật' : 'Đã tắt'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div>
                        <div className="font-black text-slate-900">Đăng nhập FaceID / Vân tay</div>
                        <div className="text-[11px] text-slate-500">Mở khóa nhanh trên thiết bị di động cá nhân</div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleBiometricSetting}
                        className={`px-3 py-1.5 rounded-lg font-black text-[11px] ${
                          securityState.biometricLogin
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {securityState.biometricLogin ? 'Đang bật' : 'Đã tắt'}
                      </button>
                    </div>

                    {/* Liên kết tài khoản Google & Apple */}
                    <div className="p-3 rounded-xl border border-slate-200 space-y-2">
                      <div className="font-black text-slate-800">Tài khoản liên kết đăng nhập nhanh</div>
                      <div className="flex items-center justify-between">
                        <span>Tài khoản Google ({customerProfileForm.email})</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSecurityState((p) => ({ ...p, googleLinked: !p.googleLinked }));
                            notify('Đã cập nhật liên kết tài khoản Google!');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            securityState.googleLinked
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {securityState.googleLinked ? '✓ Đã liên kết' : 'Liên kết ngay'}
                        </button>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Tài khoản Apple ID</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSecurityState((p) => ({ ...p, appleLinked: !p.appleLinked }));
                            notify('Đã cập nhật liên kết tài khoản Apple ID!');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            securityState.appleLinked
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {securityState.appleLinked ? '✓ Đã liên kết' : 'Liên kết ngay'}
                        </button>
                      </div>
                    </div>

                    {/* Đổi mật khẩu */}
                    <div className="p-3 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-slate-800 flex items-center gap-1">
                          <KeyRound className="w-3.5 h-3.5 text-sky-600" /> Đổi mật khẩu đăng nhập
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Đổi lần cuối: {securityState.lastPasswordChange}
                        </span>
                      </div>
                      <input
                        type="password"
                        value={securityState.newPassword}
                        onChange={(e) =>
                          setSecurityState((p) => ({ ...p, newPassword: e.target.value }))
                        }
                        placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                      />
                      <input
                        type="password"
                        value={securityState.confirmPassword}
                        onChange={(e) =>
                          setSecurityState((p) => ({ ...p, confirmPassword: e.target.value }))
                        }
                        placeholder="Nhập lại mật khẩu mới..."
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (securityState.newPassword.length < 6) {
                            notify('Mật khẩu mới cần tối thiểu 6 ký tự!');
                            return;
                          }
                          if (securityState.newPassword !== securityState.confirmPassword) {
                            notify('Mật khẩu nhập lại chưa khớp!');
                            return;
                          }
                          setSecurityState((p) => ({
                            ...p,
                            newPassword: '',
                            confirmPassword: '',
                            lastPasswordChange: 'Hôm nay',
                          }));
                          notify('Đã cập nhật mật khẩu bảo mật thành công!');
                        }}
                        className="w-full py-2.5 bg-slate-900 text-white font-black rounded-xl"
                      >
                        Cập nhật mật khẩu mới
                      </button>
                    </div>
                  </div>
                </div>
              ) : profileSection === 'WALLET' ? (
                /* CHI TIẾT 2.1: VÍ TRAVEL CAR */
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <button
                      type="button"
                      onClick={() => setProfileSection('OVERVIEW')}
                      className="text-xs font-black text-sky-700 hover:underline"
                    >
                      ← Quay lại Cá nhân
                    </button>
                    <span className="text-xs font-black uppercase text-slate-800">Ví TRAVEL CAR</span>
                  </div>

                  <div className="bg-gradient-to-br from-slate-900 to-sky-950 text-white rounded-2xl p-4 space-y-1">
                    <div className="text-[11px] text-sky-300 font-bold uppercase">Số dư khả dụng trong Ví</div>
                    <div className="text-3xl font-black text-emerald-400">{formatVND(walletBalance)}</div>
                    <div className="text-[11px] text-slate-300 pt-1">
                      • Đặt cọc giữ xe tức thì không cần chờ đối soát QR
                      <br />• Tiền hoàn cọc khi hủy chuyến tự động cộng về Ví 100%
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <label className="font-black text-slate-800 block">Nạp thêm tiền vào Ví (VNĐ)</label>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                      Bản demo không kết nối ngân hàng và không trừ tiền thật. Không nhập thẻ thật hoặc OTP; chỉ dùng dữ liệu thẻ thử.
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[1000000, 2000000, 5000000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setWalletTopupInput(String(amt))}
                          className={`py-2 rounded-xl border font-black ${
                            Number(walletTopupInput) === amt
                              ? 'bg-sky-50 border-sky-600 text-sky-800'
                              : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          +{formatVND(amt)}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      value={walletTopupInput}
                      onChange={(e) => setWalletTopupInput(e.target.value)}
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-xl font-black text-base text-sky-700"
                    />
                    <label htmlFor="wallet-topup-method" className="font-black text-slate-800 block">
                      Thanh toán bằng
                    </label>
                    <select
                      id="wallet-topup-method"
                      value={walletTopupMethodId}
                      onChange={(e) => setWalletTopupMethodId(e.target.value)}
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white font-semibold"
                    >
                      {paymentMethods.map((method) => (
                        <option key={method.id} value={method.id}>
                          {method.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setProfileSection('PAYMENT_METHODS')}
                      className="text-left text-[11px] font-bold text-sky-700 underline"
                    >
                      Quản lý ngân hàng, thẻ và ví liên kết
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const addAmt = Number(walletTopupInput);
                        const selectedMethod = paymentMethods.find((method) => method.id === walletTopupMethodId);
                        if (!Number.isSafeInteger(addAmt) || addAmt < 50000) {
                          notify('Nhập số tiền nguyên VNĐ từ 50.000đ trở lên.');
                          return;
                        }
                        if (!selectedMethod) {
                          notify('Vui lòng liên kết và chọn phương thức thanh toán trước.');
                          return;
                        }
                        setWalletBalance((prev) => prev + addAmt);
                        setCustomerTransactions((prev) => [
                          {
                            id: `GD-${Math.floor(100000 + Math.random() * 900000)}`,
                            title: 'Nạp ví TRAVEL CAR (mô phỏng)',
                            date: new Date().toLocaleString('vi-VN', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            }),
                            amount: addAmt,
                            type: 'IN',
                            method: selectedMethod.label,
                            status: 'Mô phỏng',
                          },
                          ...prev,
                        ]);
                        notify(`Đã mô phỏng nạp ${formatVND(addAmt)} vào Ví TRAVEL CAR. Không có tiền thật được trừ.`);
                      }}
                      className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl"
                    >
                      Mô phỏng nạp {formatVND(Number(walletTopupInput) || 0)} vào Ví
                    </button>
                  </div>
                </div>
              ) : profileSection === 'PAYMENT_METHODS' ? (
                /* CHI TIẾT 2.2: PHƯƠNG THỨC THANH TOÁN */
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <button
                      type="button"
                      onClick={() => setProfileSection('OVERVIEW')}
                      className="text-xs font-black text-sky-700 hover:underline"
                    >
                      ← Quay lại Cá nhân
                    </button>
                    <span className="text-xs font-black uppercase text-slate-800">Phương thức thanh toán</span>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                    Chỉ dùng thẻ thử nghiệm. Chưa kết nối cổng thanh toán; số thẻ đầy đủ/CVV chỉ được dùng tạm để kiểm tra biểu mẫu, không gửi hoặc lưu. Danh sách chỉ giữ tên, ngân hàng, 4 số cuối và ngày hết hạn; không nhập OTP hay thẻ thật.
                  </div>

                  <div className="space-y-2">
                    {paymentMethods.map((pm) => (
                      <div
                        key={pm.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                          pm.isDefault ? 'border-sky-500 bg-sky-50/60' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-black text-slate-900 truncate">{pm.label}</div>
                          <div className="text-[11px] text-slate-500">
                            Chủ thẻ/TK: {pm.holder}
                            {pm.expiry ? ` • HSD ${pm.expiry}` : ''} •{' '}
                            <span className="text-sky-700 font-bold">{pm.badge}</span>
                          </div>
                        </div>
                        {!pm.isDefault ? (
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentMethods((prev) =>
                                prev.map((item) => ({
                                  ...item,
                                  isDefault: item.id === pm.id,
                                  badge: item.id === pm.id ? 'Mặc định hoàn cọc' : 'Đã liên kết',
                                }))
                              );
                              notify(`Đã đặt ${pm.label} làm mặc định cho bản mô phỏng.`);
                            }}
                            className="px-2.5 py-1 border border-slate-300 rounded-lg font-bold text-[11px] shrink-0"
                          >
                            Đặt mặc định
                          </button>
                        ) : (
                          <span className="px-2.5 py-1 bg-sky-600 text-white rounded-lg font-black text-[10px] shrink-0">
                            Mặc định
                          </span>
                        )}
                      </div>
                    ))}
                  </div>

                  {!showAddPaymentForm ? (
                    <button
                      type="button"
                      onClick={() => setShowAddPaymentForm(true)}
                      className="w-full py-2.5 border-2 border-dashed border-sky-400 text-sky-700 font-black text-xs rounded-xl flex items-center justify-center gap-1"
                    >
                      <Plus className="w-4 h-4" /> Thêm thẻ ngân hàng / Ví điện tử
                    </button>
                  ) : (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 text-xs">
                      <div className="font-black text-slate-800">Liên kết phương thức thanh toán mới</div>
                      <select
                        value={newPaymentType}
                        onChange={(e) => {
                          setNewPaymentType(e.target.value);
                          if (e.target.value === 'EWALLET') clearNewPaymentCardDetails();
                        }}
                        className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white font-semibold"
                      >
                        <option value="BANK">Thẻ nội địa NAPAS</option>
                        <option value="CARD">Thẻ quốc tế / thẻ ghi nợ</option>
                        <option value="EWALLET">Ví điện tử</option>
                      </select>
                      {newPaymentType === 'EWALLET' ? (
                        <select
                          value={newPaymentWallet}
                          onChange={(e) => setNewPaymentWallet(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white font-semibold"
                        >
                          <option value="MoMo">MoMo</option>
                          <option value="ZaloPay">ZaloPay</option>
                          <option value="VNPay">VNPay</option>
                        </select>
                      ) : (
                        <>
                          <select
                            value={newPaymentBank}
                            onChange={(e) => setNewPaymentBank(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white font-semibold"
                          >
                            {VIETNAM_BANKS.map((bank) => (
                              <option key={bank} value={bank}>
                                {bank}
                              </option>
                            ))}
                          </select>
                          {newPaymentType === 'CARD' && (
                            <select
                              value={newPaymentNetwork}
                              onChange={(e) => setNewPaymentNetwork(e.target.value)}
                              className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white font-semibold"
                            >
                              <option value="NAPAS">NAPAS (thẻ nội địa)</option>
                              <option value="Visa">Visa</option>
                              <option value="Mastercard">Mastercard</option>
                              <option value="JCB">JCB</option>
                            </select>
                          )}
                          <label className="block space-y-1">
                            <span className="font-bold text-slate-700">Tên chủ thẻ</span>
                            <input
                              type="text"
                              autoComplete="off"
                              value={newPaymentCardholder}
                              onChange={(e) => setNewPaymentCardholder(e.target.value)}
                              placeholder="Tên in trên thẻ"
                              maxLength={80}
                              className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="font-bold text-slate-700">Số thẻ (chỉ nhập thẻ thử)</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              autoComplete="off"
                              value={newPaymentCardNumber}
                              onChange={(e) =>
                                setNewPaymentCardNumber(e.target.value.replace(/[^\d -]/g, '').slice(0, 23))
                              }
                              placeholder="4111 1111 1111 1111"
                              maxLength={23}
                              className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                            />
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="block space-y-1">
                              <span className="font-bold text-slate-700">Ngày hết hạn</span>
                              <input
                                type="month"
                                autoComplete="off"
                                min={new Date().toISOString().slice(0, 7)}
                                value={newPaymentExpiry}
                                onChange={(e) => setNewPaymentExpiry(e.target.value)}
                                className="w-full px-2 py-2 border border-slate-300 rounded-xl bg-white"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="font-bold text-slate-700">CVV (thẻ thử)</span>
                              <input
                                type="password"
                                inputMode="numeric"
                                autoComplete="off"
                                value={newPaymentCvv}
                                onChange={(e) => setNewPaymentCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                placeholder="3–4 số"
                                maxLength={4}
                                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white"
                              />
                            </label>
                          </div>
                        </>
                      )}
                      <div className="text-[10px] leading-relaxed text-slate-500">
                        Thẻ số chỉ dùng thử biểu mẫu, chưa xác thực thanh toán. Khi thêm, số thẻ đầy đủ và CVV sẽ bị loại bỏ; chỉ lưu 4 số cuối và ngày hết hạn trong phiên hiện tại.
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddPaymentForm(false);
                            clearNewPaymentCardDetails();
                          }}
                          className="px-3 py-1.5 text-slate-600 font-bold"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const isCardMethod = newPaymentType !== 'EWALLET';
                            const cardDigits = newPaymentCardNumber.replace(/\D/g, '');
                            const expiryMonth = new Date().toISOString().slice(0, 7);
                            if (
                              isCardMethod &&
                              (!newPaymentCardholder.trim() ||
                                !isValidCardNumber(newPaymentCardNumber) ||
                                !newPaymentExpiry ||
                                newPaymentExpiry < expiryMonth ||
                                !/^\d{3,4}$/.test(newPaymentCvv))
                            ) {
                              notify('Kiểm tra tên chủ thẻ, số thẻ thử hợp lệ, ngày hết hạn và CVV 3–4 số.');
                              return;
                            }
                            const networkLabel =
                              newPaymentType === 'BANK' ? 'NAPAS' : newPaymentNetwork;
                            const expiryLabel = newPaymentExpiry
                              ? `${newPaymentExpiry.slice(5, 7)}/${newPaymentExpiry.slice(2, 4)}`
                              : '';
                            const methodLabel = isCardMethod
                              ? `${newPaymentBank} • ${networkLabel} •••• ${cardDigits.slice(-4)}`
                              : `${newPaymentWallet} (demo)`;
                            setPaymentMethods((prev) => [
                              ...prev,
                              {
                                id: `pm-${Date.now()}`,
                                type: newPaymentType,
                                label: methodLabel,
                                holder: isCardMethod
                                  ? newPaymentCardholder.trim().toUpperCase()
                                  : customerProfileForm.fullName.toUpperCase(),
                                expiry: expiryLabel,
                                isDefault: false,
                                badge: 'Chưa kết nối cổng thật',
                              },
                            ]);
                            clearNewPaymentCardDetails();
                            setShowAddPaymentForm(false);
                            notify(`Đã thêm ${methodLabel} vào danh sách mô phỏng.`);
                          }}
                          className="px-3.5 py-1.5 bg-sky-600 text-white font-black rounded-lg"
                        >
                          Lưu liên kết
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* CHI TIẾT 2.3: LỊCH SỬ GIAO DỊCH */
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <button
                      type="button"
                      onClick={() => setProfileSection('OVERVIEW')}
                      className="text-xs font-black text-sky-700 hover:underline"
                    >
                      ← Quay lại Cá nhân
                    </button>
                    <span className="text-xs font-black uppercase text-slate-800">
                      Lịch sử giao dịch ({customerTransactions.length})
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {customerTransactions.map((tx) => (
                      <div key={tx.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-black text-slate-900 truncate">{tx.title}</div>
                          <div className="text-[11px] text-slate-500">
                            {tx.date} • {tx.method}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">Mã GD: {tx.id}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`text-sm font-black ${
                              tx.type === 'IN' ? 'text-emerald-600' : 'text-orange-600'
                            }`}
                          >
                            {tx.type === 'IN' ? `+${formatVND(tx.amount)}` : `-${formatVND(Math.abs(tx.amount))}`}
                          </div>
                          <span className="inline-block text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                            {tx.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            ) : (
              /* GIAO DIỆN TAB CÁ NHÂN CHO NHÀ XE ĐỐI TÁC */
              <div className="space-y-3">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase text-slate-800">Tài khoản Nhà xe & Gara</span>
                    <span className="text-xs font-black text-emerald-700">Ví ký quỹ: {formatVND(PARTNER_ESCROW)}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                      <div className="text-base font-black text-slate-900">{partnerFleet.length}</div>
                      <div className="text-[10px] text-slate-500">Tổng đầu xe</div>
                    </div>
                    <div className="bg-emerald-50 rounded-xl p-2.5 border border-emerald-200">
                      <div className="text-base font-black text-emerald-700">
                        {fleetStats.ready}
                      </div>
                      <div className="text-[10px] text-emerald-800">Sẵn sàng</div>
                    </div>
                    <div className="bg-sky-50 rounded-xl p-2.5 border border-sky-200">
                      <div className="text-base font-black text-sky-700">100/100</div>
                      <div className="text-[10px] text-sky-800">Điểm uy tín</div>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  {[
                    {
                      icon: FileText,
                      title: 'Hợp đồng điện tử & Hóa đơn VAT',
                      desc: 'Xem lại và tải file PDF các hợp đồng đã ký',
                      action: () => {
                        if (selectedBid) {
                          setContractModalOpen(true);
                        } else {
                          notify('Bạn chưa có hợp đồng nào đang hiệu lực.');
                        }
                      },
                    },
                    {
                      icon: HelpCircle,
                      title: 'Tổng đài hỗ trợ điều hành 24/7',
                      desc: 'Hotline xử lý sự cố lộ trình: 1900 6868',
                      action: () => notify('Đang kết nối tổng đài điều hành TRAVEL CAR 1900 6868...'),
                    },
                  ].map((row) => {
                    const IconComp = row.icon;
                    return (
                      <button
                        key={row.title}
                        type="button"
                        onClick={row.action}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                            <IconComp className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900 truncate">{row.title}</div>
                            <div className="text-[11px] text-slate-500 truncate">{row.desc}</div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        ) : activeAppRole === 'CUSTOMER' ? (
          tripStatus === 'COMPLETED' && selectedBid ? (
            <TripCompletionReview
              bid={selectedBid}
              tripForm={tripForm}
              review={tripReview}
              onRate={(field, stars) => setTripReview((previous) => ({ ...previous, [field]: stars }))}
              onCommentChange={(comment) => setTripReview((previous) => ({ ...previous, comment }))}
              onSubmit={handleSubmitTripReview}
              onLater={() => setBottomTab('ACTIVITY')}
            />
          ) : isBookedTrip ? (
            /* ============================================================================
               TRANG CHỦ KHÁCH HÀNG SAU KHI ĐẶT CỌC THÀNH CÔNG
               ============================================================================ */
            <section className="space-y-3.5">
              <div className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 bg-white/20 px-2.5 py-0.5 rounded-full text-[11px] font-black">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {tripStatus === 'IN_PROGRESS' ? 'ĐANG TRÊN HÀNH TRÌNH' : 'ĐÃ ĐẶT CỌC GIỮ CHỖ'} • {tripForm.tripCode}
                  </div>
                  <h2 className="text-base sm:text-lg font-black leading-snug">
                    {pickupPoints[0]?.name.split(',')[0]} → {tripForm.destination.shortName}
                  </h2>
                  <p className="text-xs text-emerald-50">
                    {formatDateVi(tripForm.startDate)} ({tripForm.pickupTime}) → {formatDateVi(tripForm.endDate)} ({tripForm.dropoffTime}) •{' '}
                    <strong>{VEHICLE_SPECS[tripForm.seats].name}</strong>
                  </p>
                </div>
                <div className="hidden sm:block shrink-0">
                  <HappyCarIcon size={96} />
                </div>
              </div>

              <InternalLiveGpsMap
                isUnlocked={trackingWindowInfo.isUnlocked}
                minutesToPickup={trackingWindowInfo.minutesToPickup}
                onUnlockPreview={() => setForceUnlockTracking(true)}
                driverGps={driverLiveGps}
                pickupPoints={pickupPoints}
                addonStops={routeAddonStops}
                destination={tripForm.destination}
                selectedBid={selectedBid}
                tripStatus={tripStatus}
                isSimulating={isSimulatingGps}
                onToggleSimulate={() => setIsSimulatingGps((prev) => !prev)}
                onRequestDeviceGps={handleUseDriverDeviceGps}
                isPartnerView={false}
                trackingToken={trackingToken}
              />

              <DriverCard
                bid={selectedBid}
                showReviews={true}
                onOpenPhotos={(tab) => setPhotoModal({ open: true, bid: selectedBid, tab })}
                etaText={`Đón khách lúc ${tripForm.pickupTime} ngày ${formatDateVi(tripForm.startDate)} tại ${
                  (pickupPoints[0] && pickupPoints[0].name.split(',')[0]) || 'điểm đón'
                }`}
              />

              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-slate-800">Chi tiết thanh toán chuyến đi</span>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    Đã giữ giá trọn gói
                  </span>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  <div className="py-1.5 flex justify-between">
                    <span className="text-slate-500">Tổng giá cước hợp đồng ({pricingBounds.totalKm} km)</span>
                    <span className="font-bold text-slate-900">{formatVND(selectedBid.totalPrice + approvedAddonsTotal)}</span>
                  </div>
                  <div className="py-1.5 flex justify-between text-emerald-700">
                    <span>Đã đặt cọc qua sàn TRAVEL CAR</span>
                    <span className="font-bold">- {formatVND(selectedBid.depositRequired)}</span>
                  </div>
                  <div className="pt-2 flex justify-between items-center">
                    <span className="font-black text-slate-900">Cần thanh toán nốt lúc trả khách</span>
                    <span className="text-base font-black text-orange-600">
                      {formatVND(Math.max(0, selectedBid.totalPrice + approvedAddonsTotal - selectedBid.depositRequired))}
                    </span>
                  </div>
                </div>

                <div className="pt-1 border-t border-slate-100 space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowAddonSheet((prev) => !prev)}
                    aria-expanded={showAddonSheet}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-orange-300 bg-orange-50 px-3 py-3 text-left text-sm font-black text-orange-900 hover:bg-orange-100"
                  >
                    <span className="flex items-center gap-2">
                      <Plus className="h-4 w-4 text-orange-700" />
                      Phát sinh điểm đi / ghé thăm thêm
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-orange-800">
                      {inTripAddons.length} điểm
                    </span>
                  </button>
                  {showAddonSheet && (
                    <div className="mt-2 bg-orange-50/70 border border-orange-200 rounded-xl p-3 space-y-2 text-xs">
                      <div className="flex flex-wrap gap-1.5">
                        {NEARBY_ADDON_SUGGESTIONS.map((s) => (
                          <button
                            key={s.name}
                            type="button"
                            onClick={() => {
                              handleAddonNameChange(s.name);
                              setAddonWaitHours(s.defaultHours);
                            }}
                            className="px-2 py-1 bg-white border border-orange-300 rounded-lg text-[11px] font-semibold text-orange-900"
                          >
                            {s.name}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={addonName}
                            onChange={(e) => handleAddonNameChange(e.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                void handleSearchAddonLocation();
                              }
                            }}
                            placeholder="Nhập địa chỉ hoặc dán tọa độ..."
                            className="min-w-0 flex-1 px-2.5 py-1.5 bg-white border border-orange-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSearchAddonLocation()}
                            disabled={isSearchingAddonLocation}
                            className="shrink-0 rounded-lg bg-slate-900 px-2 py-1.5 text-[10px] font-black text-white disabled:opacity-60"
                          >
                            {isSearchingAddonLocation ? 'Đang tìm...' : 'Tìm trên bản đồ'}
                          </button>
                        </div>
                        <div className="flex items-center gap-1 bg-white border border-orange-300 rounded-lg px-2.5 py-1.5">
                          <span className="text-slate-500">Lệch:</span>
                          <input
                            type="number"
                            value={addonLocation && !isCalculatingAddonRoute && !addonRouteError ? addonDetourKm : ''}
                            readOnly
                            placeholder="—"
                            className="w-12 font-bold text-right"
                          />
                          <span>km</span>
                        </div>
                        <div className="flex items-center gap-1 bg-white border border-orange-300 rounded-lg px-2.5 py-1.5">
                          <span className="text-slate-500">Chờ:</span>
                          <input
                            type="number"
                            step="0.5"
                            value={addonWaitHours}
                            onChange={(e) => setAddonWaitHours(Number(e.target.value))}
                            className="w-12 font-bold text-right"
                          />
                          <span>giờ</span>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-500">Tọa độ sẽ ghim điểm; địa chỉ được tra cứu qua OpenStreetMap/Nominatim.</p>
                      <LocationSearchResults
                        results={addonLocationResults}
                        error={addonLocationError}
                        searching={isSearchingAddonLocation}
                        onSelect={handleSelectAddonLocation}
                      />
                      {addonLocation && (
                        <div className="flex items-center justify-between gap-2 text-[10px]" role={addonRouteError ? 'alert' : 'status'}>
                          <span className={addonRouteError ? 'text-red-700' : 'font-semibold text-emerald-800'}>
                            {isCalculatingAddonRoute
                              ? 'Đang tính độ lệch theo đường lái xe...'
                              : addonRouteError
                              ? addonRouteError
                              : `Độ lệch tuyến thực tế: +${addonDetourKm.toFixed(1)} km • đã chọn thứ tự ghé ít vòng`}
                          </span>
                          {addonRouteError && (
                            <button
                              type="button"
                              onClick={() => setAddonLocation({ ...addonLocation })}
                              className="shrink-0 font-black text-sky-700 underline"
                            >
                              Thử lại
                            </button>
                          )}
                        </div>
                      )}
                      {addonLocation && (
                        <>
                          <p className="text-[10px] font-semibold text-emerald-800">
                            Đã ghim: {addonLocation.name} ({addonLocation.lat.toFixed(5)}, {addonLocation.lng.toFixed(5)})
                          </p>
                          <RouteMapPreview stops={routePreviewStops} />
                        </>
                      )}
                      <div className="flex items-center justify-between">
                        <span>
                          Phụ phí:{' '}
                          <strong className="text-orange-700">
                            {addonLocation && !isCalculatingAddonRoute && !addonRouteError
                              ? formatVND(currentAddonPrice)
                              : 'đang tính'}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={handleRequestInTripAddon}
                          disabled={!addonLocation || isCalculatingAddonRoute || Boolean(addonRouteError)}
                          className="px-3 py-1.5 bg-orange-600 text-white font-bold rounded-lg disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Gửi tài xế duyệt
                        </button>
                      </div>
                    </div>
                  )}
                  <PlaceSuggestionsPanel
                    places={places}
                    destId={tripForm.destination.id}
                    addedIds={addedPlaceIds}
                    cancellableIds={cancellablePlaceIds}
                    onAdd={handleAddPlaceToTrip}
                    onRemove={handleRemovePlaceFromTrip}
                    onOpen={(p) => setPlaceDetailId(p.id)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setContractModalOpen(true)}
                  className="py-3 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <FileText className="w-4 h-4 text-sky-400" />
                  Xem Hợp đồng điện tử & In PDF
                </button>
                {tripStatus === 'CONFIRMED' && (
                  <button
                    type="button"
                    onClick={() => openCancel('CUSTOMER')}
                    className="py-3 bg-white border-2 border-red-200 text-red-700 hover:bg-red-50 font-black text-xs rounded-xl"
                  >
                    Hủy chuyến / Chọn xe khác
                  </button>
                )}
              </div>
            </section>
          ) : (
            /* ============================================================================
               MÀN HÌNH ĐẶT XE & CHỌN BÁO GIÁ
               ============================================================================ */
            <>
              {cancelInfo && (
                <section className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-3.5 space-y-1.5 text-xs text-amber-950">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sm">
                      {cancelInfo.by === 'PARTNER'
                        ? `Nhà xe ${cancelInfo.cancelledPartnerName} đã hủy nhận chuyến`
                        : cancelInfo.by === 'WEATHER'
                        ? 'Chuyến đã hủy do thiên tai'
                        : `Đã hủy xe ${cancelInfo.cancelledPartnerName}`}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[11px]">
                      Hoàn cọc {cancelInfo.refundPct}% ({formatVND(cancelInfo.refundAmount)})
                    </span>
                  </div>
                  <p className="text-amber-900">
                    <strong>Lý do:</strong> {cancelInfo.reason}. Tiền hoàn cọc đã cộng vào Ví TRAVEL CAR và hệ thống đã mở lại danh sách các nhà xe đang đấu thầu bên dưới để bạn chọn xe mới!
                  </p>
                </section>
              )}

              {/* BƯỚC 1: CHỌN PHÂN KHÚC XE & LỊCH NGÀY KHỞI HÀNH - KẾT THÚC */}
              <section className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-wide text-slate-800 flex items-center gap-1.5">
                    <Car className="w-4 h-4 text-sky-600" />
                    1. Chọn phân khúc xe & Lịch trình ngày
                  </h2>
                  <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full">
                    Mã chuyến: {tripForm.tripCode}
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {Object.entries(VEHICLE_SPECS).map(([seatsStr, spec]) => {
                    const seats = Number(seatsStr);
                    const active = tripForm.seats === seats;
                    return (
                      <button
                        key={seats}
                        type="button"
                        onClick={() => setTripForm((prev) => ({ ...prev, seats }))}
                        className={`p-2 rounded-xl border text-center transition ${
                          active
                            ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-sky-400'
                        }`}
                      >
                        <div className="text-xs font-black">{spec.name}</div>
                        <div className={`text-[10px] truncate ${active ? 'text-sky-100' : 'text-slate-500'}`}>
                          {spec.model}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <Calendar className="w-4 h-4 text-sky-600" />
                      <span>
                        Khởi hành: <strong className="text-sky-700">{formatDateVi(tripForm.startDate)}</strong> ({getDayOfWeekVi(tripForm.startDate)})
                        {' → '}
                        Kết thúc: <strong className="text-sky-700">{formatDateVi(tripForm.endDate)}</strong> ({getDayOfWeekVi(tripForm.endDate)})
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setTripForm((prev) => ({
                            ...prev,
                            endDate: prev.endDate > prev.startDate ? addDaysToDateStr(prev.endDate, -1) : prev.startDate,
                          }))
                        }
                        className="px-2 py-0.5 bg-white border border-slate-300 rounded text-xs font-bold hover:bg-slate-100"
                      >
                        -1 ngày
                      </button>
                      <span className="px-2 py-0.5 bg-sky-600 text-white rounded text-xs font-black">
                        {rentalDaysCount} ngày
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setTripForm((prev) => ({
                            ...prev,
                            endDate: addDaysToDateStr(prev.endDate, 1),
                          }))
                        }
                        className="px-2 py-0.5 bg-white border border-slate-300 rounded text-xs font-bold hover:bg-slate-100"
                      >
                        +1 ngày
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <button
                      type="button"
                      onClick={() => setCalendarStart((prev) => addDaysToDateStr(prev, -7))}
                      className="px-2 py-0.5 bg-white border border-slate-300 rounded hover:bg-slate-100"
                    >
                      ‹ Tuần trước
                    </button>
                    <span>
                      {formatDateVi(calendarGridDays[0])} → {formatDateVi(calendarGridDays[calendarGridDays.length - 1])}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCalendarStart((prev) => addDaysToDateStr(prev, 7))}
                      className="px-2 py-0.5 bg-white border border-slate-300 rounded hover:bg-slate-100"
                    >
                      Tuần sau ›
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {calendarGridDays.map((dStr) => {
                      const isStart = dStr === tripForm.startDate;
                      const isEnd = dStr === tripForm.endDate;
                      const inRange = dStr >= tripForm.startDate && dStr <= tripForm.endDate;
                      const holiday = HOLIDAY_EVENTS[dStr];
                      const [, mStr, dayNum] = dStr.split('-');
                      return (
                        <button
                          key={dStr}
                          type="button"
                          onClick={() => handleCalendarDayClick(dStr)}
                          title={`${getDayOfWeekVi(dStr)}, ${formatDateVi(dStr)}${holiday ? ` • ${holiday.label}` : ''}`}
                          className={`py-1.5 px-1 rounded-lg text-center border transition ${
                            isStart || isEnd
                              ? 'bg-sky-600 border-sky-700 text-white font-black shadow-xs'
                              : inRange
                              ? 'bg-sky-100 border-sky-300 text-sky-900 font-bold'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-sky-400'
                          }`}
                        >
                          <div className="text-[11px]">{dayNum}/{mStr}</div>
                          <div className="text-[9px] opacity-80 truncate">
                            {isStart ? 'Đi' : isEnd ? 'Về' : holiday ? 'Lễ' : getDayOfWeekVi(dStr).replace('Thứ ', 'T')}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-slate-500">Dịp đặc biệt:</span>
                    {[
                      { label: 'Tết Dương 01/01/2027', start: '2027-01-01', end: '2027-01-02' },
                      { label: 'Mùng 1 Tết Âm (06/02/2027)', start: '2027-02-06', end: '2027-02-08' },
                      { label: 'Lễ 30/4 - 1/5', start: '2027-04-30', end: '2027-05-01' },
                      { label: 'Mùa Hội Hè Cao Điểm', start: '2027-06-15', end: '2027-06-16' },
                      { label: 'Giỗ Tổ Hùng Vương', start: '2027-04-16', end: '2027-04-16' },
                      { label: 'Quốc khánh 2/9', start: '2027-09-01', end: '2027-09-02' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setTripForm((prev) => ({ ...prev, startDate: preset.start, endDate: preset.end }));
                          setCalendarStart(addDaysToDateStr(preset.start, -2));
                          setSelectingEndDate(false);
                        }}
                        className="text-[10px] font-bold px-2 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* BƯỚC 2: ĐIỂM ĐÓN & ĐIỂM ĐẾN CHÍNH */}
              <section className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black uppercase tracking-wide text-slate-800 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-orange-600" />
                    2. Điểm đón & Điểm đến chính (OpenStreetMap / link vị trí)
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowAddPickupForm((prev) => !prev)}
                    className="text-xs font-bold text-sky-700 hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm điểm đón ({pickupPoints.length}/5)
                  </button>
                </div>

                <div className="relative space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-black text-slate-800">Điểm đón (Xuất phát)</label>
                    <button
                      type="button"
                      onClick={() => handleUseCurrentGps('MAIN_PICKUP')}
                      className="flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200"
                    >
                      <LocateFixed className="w-3.5 h-3.5" />
                      Vị trí hiện tại (GPS)
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-4" />
                    <input
                      type="text"
                      value={pickupSearchText}
                      onFocus={() => setShowPickupDropdown(true)}
                      onChange={(e) => {
                        setPickupSearchText(e.target.value);
                        setShowPickupDropdown(true);
                      }}
                      placeholder="Nhập địa chỉ đón..."
                      className="w-full pl-11 pr-10 py-3.5 text-base font-semibold text-slate-900 placeholder:text-slate-500 bg-white border-2 border-slate-300 rounded-xl focus:outline-none focus:border-sky-500"
                    />
                    {pickupSearchText && (
                      <button
                        type="button"
                        onClick={() => {
                          setPickupSearchText('');
                          setShowPickupDropdown(true);
                        }}
                        className="absolute right-3 top-4 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {showPickupDropdown && (
                    <div className="absolute z-20 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100">
                      {filteredPickupSuggestions.map((place) => (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() => {
                            setPickupSearchText(place.name);
                            setShowPickupDropdown(false);
                            setPickupPoints((prev) =>
                              prev.map((p, idx) =>
                                idx === 0 ? { ...p, name: place.name, lat: place.lat, lng: place.lng } : p
                              )
                            );
                          }}
                          className="w-full text-left px-3.5 py-3 hover:bg-sky-50 text-sm flex items-start justify-between gap-2"
                        >
                          <span className="font-semibold text-slate-800">{place.name}</span>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            {place.lat.toFixed(3)}, {place.lng.toFixed(3)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openLocationPicker('MAIN_PICKUP', 'Chọn điểm đón', {
                      name: pickupPoints[0].name,
                      lat: pickupPoints[0].lat,
                      lng: pickupPoints[0].lng,
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2.5 text-xs font-black text-sky-800 hover:bg-sky-100"
                >
                  <MapPin className="h-4 w-4" />
                  Chọn điểm đón trên bản đồ miễn phí
                </button>

                {pickupPoints.length > 1 && (
                  <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-sky-900">
                        Lộ trình đón {pickupPoints.length} điểm (Chờ miễn phí 10 phút/điểm):
                      </span>
                      <button
                        type="button"
                        onClick={handleOptimizePickupOrder}
                        className="flex items-center gap-1 px-2 py-1 bg-sky-600 text-white rounded-lg text-[10px] font-bold hover:bg-sky-700"
                      >
                        <ArrowUpDown className="w-3 h-3" />
                        Tối ưu thứ tự đón & giờ đón
                      </button>
                    </div>
                    {pickupPoints.map((pt, idx) => (
                      <div
                        key={pt.id}
                        className="flex items-center justify-between text-xs bg-white p-2 rounded-lg border border-sky-100"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-black text-sky-700 mr-1.5">
                            #{idx + 1} ({pt.eta})
                          </span>
                          <span className="font-semibold text-slate-800">{pt.name}</span>
                          <div className="text-[10px] text-slate-500">
                            {pt.contactName} • {pt.passengers} khách
                          </div>
                        </div>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => setPickupPoints((prev) => prev.filter((item) => item.id !== pt.id))}
                            className="text-red-500 hover:text-red-700 p-1"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {showAddPickupForm && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">Thêm điểm đón thành viên</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleUseCurrentGps('EXTRA_PICKUP')}
                          className="text-[10px] font-bold text-emerald-700 flex items-center gap-1"
                        >
                          <LocateFixed className="w-3 h-3" /> GPS hiện tại
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openLocationPicker(
                              'EXTRA_PICKUP',
                              'Chọn điểm đón thành viên',
                              newPickupCoordinates
                                ? { name: newPickupAddress || 'Điểm đón thành viên', ...newPickupCoordinates }
                                : {
                                    name: pickupPoints[0].name,
                                    lat: pickupPoints[0].lat,
                                    lng: pickupPoints[0].lng,
                                  }
                            )
                          }
                          className="text-[10px] font-bold text-sky-700 flex items-center gap-1"
                        >
                          <MapPin className="w-3 h-3" /> Bản đồ miễn phí
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={newPickupAddress}
                      onChange={(e) => {
                        setNewPickupAddress(e.target.value);
                        setNewPickupCoordinates(null);
                      }}
                      placeholder="Nhập tên điểm đón hoặc chọn vị trí trên bản đồ..."
                      className="w-full px-3 py-2.5 text-sm font-medium border border-slate-300 rounded-lg bg-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newPickupContact}
                        onChange={(e) => setNewPickupContact(e.target.value)}
                        placeholder="Tên & SĐT người đón"
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                      <input
                        type="number"
                        value={newPickupPax}
                        onChange={(e) => setNewPickupPax(e.target.value)}
                        placeholder="Số khách lên xe"
                        className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddPickupForm(false)}
                        className="px-3 py-1 text-xs text-slate-600 font-semibold"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={handleAddPickupMember}
                        className="px-3 py-1 bg-sky-600 text-white text-xs font-bold rounded-lg"
                      >
                        Lưu điểm đón
                      </button>
                    </div>
                  </div>
                )}

                <div className="relative space-y-1.5 pt-1 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex-1 text-sm font-black text-slate-800">
                      Điểm trả khách / Điểm đến chính của hợp đồng (Du lịch / Nhà người thân / Homestay)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        openLocationPicker('DESTINATION', 'Chọn điểm trả khách', {
                          name: tripForm.destination.name,
                          lat: tripForm.destination.lat,
                          lng: tripForm.destination.lng,
                        })
                      }
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-orange-300 bg-orange-50 px-2.5 py-1.5 text-[11px] font-black text-orange-800 hover:bg-orange-100"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Bản đồ miễn phí
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="w-5 h-5 text-orange-500 absolute left-3.5 top-4" />
                    <input
                      type="text"
                      value={destSearchText}
                      onFocus={() => setShowDestDropdown(true)}
                      onChange={(e) => {
                        setDestSearchText(e.target.value);
                        setShowDestDropdown(true);
                      }}
                      placeholder="Tìm điểm du lịch, nhà người thân, khách sạn..."
                      className="w-full pl-11 pr-10 py-3.5 text-base font-semibold text-slate-900 placeholder:text-slate-500 bg-white border-2 border-slate-300 rounded-xl focus:outline-none focus:border-orange-500"
                    />
                    {destSearchText && (
                      <button
                        type="button"
                        onClick={() => {
                          setDestSearchText('');
                          setShowDestDropdown(true);
                        }}
                        className="absolute right-3 top-4 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {showDestDropdown && (
                    <div className="absolute z-20 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                      {filteredDestSuggestions.map((place) => (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() => {
                            setTripForm((prev) => ({ ...prev, destination: place }));
                            setDestSearchText(place.name);
                            setShowDestDropdown(false);
                            setShowRoutePreview(true);
                          }}
                          className="w-full text-left px-3.5 py-3 hover:bg-orange-50 text-sm flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold text-slate-800">{place.name}</div>
                            <div className="text-[10px] text-slate-500">
                              Đường rộng ~{place.roadWidthM}m • Cách Hà Nội {place.distanceFromHanoi}km
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-orange-600 shrink-0">Chọn</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-1.5 pt-1">
                    <input
                      type="text"
                      value={tripForm.zaloLinkInput}
                      onChange={(e) => handleDestinationLocationInputChange(e.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          void handleParseZaloLink();
                        }
                      }}
                      placeholder="Nhập địa chỉ hoặc dán tọa độ/link Maps..."
                      className="flex-1 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-500 border border-slate-300 rounded-xl bg-slate-50"
                    />
                    <button
                      type="button"
                      onClick={() => void handleParseZaloLink()}
                      disabled={isSearchingDestinationLocation}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white text-xs font-bold rounded-xl shrink-0"
                    >
                      {isSearchingDestinationLocation ? 'Đang tìm...' : 'Tìm trên bản đồ'}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Có thể gõ địa chỉ hoặc dán tọa độ. Địa chỉ được tìm qua OpenStreetMap/Nominatim.
                  </p>
                  <LocationSearchResults
                    results={destinationLocationResults}
                    error={destinationLocationError}
                    searching={isSearchingDestinationLocation}
                    onSelect={handleSelectDestinationResult}
                  />

                  <div className="pt-1.5">
                    <button
                      type="button"
                      onClick={() => setShowAddonSheet((prev) => !prev)}
                      aria-expanded={showAddonSheet}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-orange-300 bg-orange-50 px-3 py-3 text-left text-sm font-black text-orange-900 hover:bg-orange-100"
                    >
                      <span className="flex items-center gap-2">
                        <Plus className="h-4 w-4 text-orange-700" />
                        Phát sinh điểm đi / ghé thăm thêm
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-orange-800">
                        {inTripAddons.length} điểm
                      </span>
                    </button>
                    {inTripAddons.length > 0 && (
                      <p className="mt-1 px-1 text-[10px] font-semibold text-slate-500">
                        Đã thêm {inTripAddons.length} điểm phát sinh
                      </p>
                    )}
                  </div>

                  {showAddonSheet && (
                    <div className="mt-2 bg-orange-50/70 border border-orange-200 rounded-xl p-3 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-orange-900">Chọn hoặc nhập điểm đi phát sinh:</span>
                        <button
                          type="button"
                          onClick={() => setShowAddonSheet(false)}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {NEARBY_ADDON_SUGGESTIONS.map((s) => (
                          <button
                            key={s.name}
                            type="button"
                            onClick={() => {
                              handleAddonNameChange(s.name);
                              setAddonWaitHours(s.defaultHours);
                            }}
                            className="px-2 py-1 bg-white border border-orange-300 rounded-lg text-[11px] font-semibold text-orange-900 hover:bg-orange-100"
                          >
                            {s.name}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={addonName}
                            onChange={(e) => handleAddonNameChange(e.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                void handleSearchAddonLocation();
                              }
                            }}
                            placeholder="Nhập địa chỉ hoặc dán tọa độ..."
                            className="min-w-0 flex-1 px-2.5 py-1.5 bg-white border border-orange-300 rounded-lg font-medium"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSearchAddonLocation()}
                            disabled={isSearchingAddonLocation}
                            className="shrink-0 rounded-lg bg-slate-900 px-2 py-1.5 text-[10px] font-black text-white disabled:opacity-60"
                          >
                            {isSearchingAddonLocation ? 'Đang tìm...' : 'Tìm trên bản đồ'}
                          </button>
                        </div>
                        <div className="flex items-center gap-1 bg-white border border-orange-300 rounded-lg px-2.5 py-1.5">
                          <span className="text-slate-500">Lệch:</span>
                          <input
                            type="number"
                            value={addonLocation && !isCalculatingAddonRoute && !addonRouteError ? addonDetourKm : ''}
                            readOnly
                            placeholder="—"
                            className="w-12 font-bold text-right"
                          />
                          <span>km</span>
                        </div>
                        <div className="flex items-center gap-1 bg-white border border-orange-300 rounded-lg px-2.5 py-1.5">
                          <span className="text-slate-500">Chờ:</span>
                          <input
                            type="number"
                            step="0.5"
                            value={addonWaitHours}
                            onChange={(e) => setAddonWaitHours(Number(e.target.value))}
                            className="w-12 font-bold text-right"
                          />
                          <span>giờ</span>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-500">Tọa độ sẽ ghim điểm; địa chỉ được tra cứu qua OpenStreetMap/Nominatim.</p>
                      <LocationSearchResults
                        results={addonLocationResults}
                        error={addonLocationError}
                        searching={isSearchingAddonLocation}
                        onSelect={handleSelectAddonLocation}
                      />
                      {addonLocation && (
                        <div className="flex items-center justify-between gap-2 text-[10px]" role={addonRouteError ? 'alert' : 'status'}>
                          <span className={addonRouteError ? 'text-red-700' : 'font-semibold text-emerald-800'}>
                            {isCalculatingAddonRoute
                              ? 'Đang tính độ lệch theo đường lái xe...'
                              : addonRouteError
                              ? addonRouteError
                              : `Độ lệch tuyến thực tế: +${addonDetourKm.toFixed(1)} km • đã chọn thứ tự ghé ít vòng`}
                          </span>
                          {addonRouteError && (
                            <button
                              type="button"
                              onClick={() => setAddonLocation({ ...addonLocation })}
                              className="shrink-0 font-black text-sky-700 underline"
                            >
                              Thử lại
                            </button>
                          )}
                        </div>
                      )}
                      {addonLocation && (
                        <>
                          <p className="text-[10px] font-semibold text-emerald-800">
                            Đã ghim: {addonLocation.name} ({addonLocation.lat.toFixed(5)}, {addonLocation.lng.toFixed(5)})
                          </p>
                          <RouteMapPreview stops={routePreviewStops} />
                        </>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <div>
                          Phụ phí tạm tính:{' '}
                          <strong className="text-sm text-orange-700">
                            {addonLocation && !isCalculatingAddonRoute && !addonRouteError
                              ? formatVND(currentAddonPrice)
                              : 'đang tính'}
                          </strong>
                        </div>
                        <button
                          type="button"
                          onClick={handleRequestInTripAddon}
                          disabled={!addonLocation || isCalculatingAddonRoute || Boolean(addonRouteError)}
                          className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-lg disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Thêm điểm phát sinh
                        </button>
                      </div>
                    </div>
                  )}

                  {inTripAddons.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {inTripAddons.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between text-xs p-2 rounded-xl bg-orange-50/50 border border-orange-200"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-bold text-slate-800">{item.name}</span>
                            <span className="text-slate-500 ml-1.5 text-[11px]">
                              (+{item.detourKm}km • chờ {item.waitHours}h)
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-black text-orange-600">+{formatVND(item.fee)}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                item.status === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : item.status === 'REJECTED'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {item.status === 'APPROVED'
                                ? 'Đã duyệt'
                                : item.status === 'REJECTED'
                                ? 'Từ chối'
                                : 'Chờ nhà xe'}
                            </span>
                            {['PENDING_PARTNER', 'REJECTED'].includes(item.status) && (
                              <button
                                type="button"
                                onClick={() => handleCancelPlaceAddon(item.id)}
                                aria-label={`Hủy điểm dừng ${item.name}`}
                                title="Hủy điểm dừng chưa được xác nhận"
                                className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[10px] font-bold text-red-600 hover:bg-red-50"
                              >
                                <X className="w-3.5 h-3.5" />
                                Hủy
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {showRoutePreview && !addonLocation && <RouteMapPreview stops={routePreviewStops} />}

                <PlaceSuggestionsPanel
                  places={places}
                  destId={tripForm.destination.id}
                  addedIds={addedPlaceIds}
                  cancellableIds={cancellablePlaceIds}
                  onAdd={handleAddPlaceToTrip}
                  onRemove={handleRemovePlaceFromTrip}
                  onOpen={(p) => setPlaceDetailId(p.id)}
                />

                {/* THỜI GIAN ĐÓN & TRẢ KHÁCH */}
                <div className="space-y-2.5 pt-1 border-t border-slate-100">
                  <label className="text-sm font-black text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-sky-600" />
                    Thời gian đón khách & trả khách
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-sky-50 border-2 border-sky-200 rounded-xl p-2.5">
                      <div className="text-[11px] font-bold text-sky-800">
                        Đón khách • {formatDateVi(tripForm.startDate)} ({getDayOfWeekVi(tripForm.startDate)})
                      </div>
                      <input
                        type="time"
                        value={tripForm.pickupTime}
                        onChange={(e) => handlePickupTimeChange(e.target.value)}
                        className="mt-1 w-full bg-white border border-sky-300 rounded-lg px-2.5 py-2 text-xl font-black text-sky-900"
                      />
                    </div>
                    <div
                      className={`rounded-xl p-2.5 border-2 ${
                        isLateDropoff || sameDayTimeError ? 'bg-red-50 border-red-300' : 'bg-orange-50 border-orange-200'
                      }`}
                    >
                      <div className="text-[11px] font-bold text-orange-800">
                        Trả khách • {formatDateVi(tripForm.endDate)} ({getDayOfWeekVi(tripForm.endDate)})
                      </div>
                      <input
                        type="time"
                        value={tripForm.dropoffTime}
                        onChange={(e) => setTripForm((prev) => ({ ...prev, dropoffTime: e.target.value }))}
                        className="mt-1 w-full bg-white border border-orange-300 rounded-lg px-2.5 py-2 text-xl font-black text-orange-900"
                      />
                      <div className="flex gap-1 mt-1.5">
                        {['18:00', '20:00', '22:00'].map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTripForm((prev) => ({ ...prev, dropoffTime: t }))}
                            className="flex-1 text-[11px] font-bold py-1 rounded-md bg-white border border-orange-300 text-orange-800 hover:bg-orange-100"
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {sameDayTimeError && (
                    <div className="bg-red-50 border border-red-300 text-red-800 rounded-xl p-2.5 text-xs font-bold">
                      Giờ trả khách phải sau giờ đón khách ({tripForm.pickupTime}).
                    </div>
                  )}
                  {isLateDropoff ? (
                    <div className="flex items-start gap-2 bg-red-50 border border-red-300 rounded-xl p-2.5 text-xs text-red-900">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>
                        Trả khách lúc <strong>{tripForm.dropoffTime}</strong> đã quá {DROPOFF_LIMIT}. Hệ thống sẽ{' '}
                        <strong>tính thêm 1 ngày thuê ({formatDateVi(billableDateList[billableDateList.length - 1])})</strong>{' '}
                        vào giá chuyến.
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 bg-amber-50 border border-amber-300 rounded-xl p-2.5 text-xs text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Lưu ý:</strong> trả khách chậm nhất <strong>{DROPOFF_LIMIT}</strong> ngày{' '}
                        {formatDateVi(tripForm.endDate)} để tài xế về nghỉ ngơi và chuẩn bị chuyến hôm sau. Quá giờ này sẽ
                        tính sang ngày mới.
                      </span>
                    </div>
                  )}
                </div>

                {narrowAlleyAlert.isNarrow && (
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex items-start gap-2.5 text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-black text-amber-900">
                        Cảnh báo đường làng / ngõ nhỏ ({narrowAlleyAlert.roadWidthM}m) so với xe{' '}
                        {VEHICLE_SPECS[tripForm.seats].name}
                      </div>
                      <p className="text-amber-800">{narrowAlleyAlert.safeParkingNote}</p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                  <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tripForm.requireVat}
                      onChange={(e) => setTripForm((prev) => ({ ...prev, requireVat: e.target.checked }))}
                      className="rounded text-sky-600"
                    />
                    <span>Xuất hóa đơn đỏ (VAT 8%) cho công ty</span>
                  </label>

                  <div className="flex gap-1.5">
                    {[
                      { id: 'ROUND_TRIP', label: 'Khứ hồi' },
                      { id: 'ONE_WAY', label: 'Một chiều' },
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTripForm((prev) => ({ ...prev, tripMode: m.id }))}
                        className={`px-2.5 py-1 rounded-lg font-bold border ${
                          tripForm.tripMode === m.id
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-900 text-white rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-slate-400">
                      Tổng lộ trình ({billableDays} ngày tính giá{isLateDropoff ? ' (+1 ngày do trả sau 22h)' : ''} • {pickupPoints.length} điểm đón):{' '}
                      <strong className="text-white">{pricingBounds.totalKm} km</strong>
                      {pricingBounds.peakNotes.length > 0 && (
                        <span className="ml-1.5 text-amber-300 font-bold">
                          ({pricingBounds.peakNotes.join(', ')})
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-black text-sky-400 mt-0.5">
                      Giá sàn – trần: {formatVND(pricingBounds.floorPrice)} – {formatVND(pricingBounds.ceilingPrice)}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      Mức đặt cọc: <strong className="text-white">{Math.round(pricingBounds.depositRate * 100)}%</strong>
                      {pricingBounds.hasMajorHoliday && (
                        <span className="ml-1 text-amber-300 font-bold">(đã +10% do dịp lễ lớn)</span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleBroadcast}
                    className="px-4 py-2.5 bg-orange-600 hover:bg-orange-500 text-white text-xs font-black rounded-xl shadow-sm"
                  >
                    {broadcastAt ? 'Phát lại yêu cầu (30 phút)' : 'Phát yêu cầu đấu thầu (30 phút)'}
                  </button>
                </div>
              </section>

              {/* BƯỚC 3: DANH SÁCH BÁO GIÁ ĐẤU THẦU */}
              <section className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black uppercase tracking-wide text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    3. Báo giá đấu thầu đã xác thực xe thật ({filteredCustomerBids.length}/{visibleBids.length})
                  </h2>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                    {TRIP_STATUS_LABEL[tripStatus]}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 p-2 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1 mr-1">
                    <Filter className="w-3.5 h-3.5 text-sky-600" />
                    Lọc mẫu đầu xe:
                  </span>
                  <button
                    type="button"
                    onClick={() => setBidModelFilter('ALL')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      bidModelFilter === 'ALL'
                        ? 'bg-sky-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:border-sky-400'
                    }`}
                  >
                    Tất cả ({visibleBids.length})
                  </button>
                  {availableBidModels.map((modelName) => (
                    <button
                      key={modelName}
                      type="button"
                      onClick={() => setBidModelFilter(modelName)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                        bidModelFilter === modelName
                          ? 'bg-sky-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:border-sky-400'
                      }`}
                    >
                      {modelName}
                    </button>
                  ))}
                </div>

                {visibleBids.length === 0 && (
                  <div className="text-center text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl py-6 px-3">
                    Chưa phát yêu cầu. Bấm <strong>"Phát yêu cầu đấu thầu"</strong> ở mục 2 để các nhà xe nhận chuyến và gửi báo giá.
                  </div>
                )}

                <div className="space-y-3">
                  {filteredCustomerBids.map((bid) => {
                    const displayedPlate =
                      bid.status === 'SELECTED' ? bid.licensePlateFull : maskLicensePlate(bid.licensePlateFull);
                    const topReview = bid.driverReviews?.[0];
                    return (
                      <div
                        key={bid.id}
                        className={`rounded-2xl border p-3.5 space-y-3 transition ${
                          bid.status === 'CANCELLED_REFUND'
                            ? 'border-slate-200 bg-slate-50 opacity-70'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-black text-slate-900">{bid.partnerName}</h4>
                              <span className="text-xs font-bold text-amber-600">★ {bid.rating}</span>
                              {bid.rating >= 4.8 && bid.partnerReviews?.length > 0 && (
                                <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[9px] font-black text-cyan-800">
                                  Gợi ý khu vực
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className="text-xs font-bold text-sky-700">{bid.vehicleModel}</span>
                              <span className="bg-blue-600 text-white text-[10px] font-black px-2 py-0.5 rounded">
                                Đời {bid.manufactureYear}
                              </span>
                              <span className="bg-amber-100 text-amber-950 border border-amber-400 font-mono text-[11px] font-black px-2 py-0.5 rounded">
                                BS: {displayedPlate}
                              </span>
                            </div>
                            <p className="text-[10px] text-emerald-700 font-bold mt-1 flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Tài xế {bid.driverName} • {bid.completedTrips} chuyến
                              </span>
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-[10px] text-slate-400 block">Giá trọn gói</span>
                            <span className="text-base font-black text-orange-600">{formatVND(bid.totalPrice)}</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => setPhotoModal({ open: true, bid, tab: 'LIVE' })}
                            className="relative h-24 rounded-xl overflow-hidden border-2 border-emerald-500"
                          >
                            <img
                              src={bid.liveCapturePhoto}
                              alt="Ảnh chụp trực tiếp"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute top-1 left-1 bg-emerald-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded">
                              LIVE GPS
                            </span>
                            <span className="absolute bottom-1 left-1 right-1 bg-black/75 text-white text-[9px] font-bold px-1 py-0.5 rounded truncate">
                              Ảnh trực tiếp
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPhotoModal({ open: true, bid, tab: 'EXTERIOR' })}
                            className="relative h-24 rounded-xl overflow-hidden border border-slate-200"
                          >
                            <img
                              src={bid.exteriorPhotos[0]}
                              alt="Ngoại thất"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute bottom-1 left-1 right-1 bg-slate-900/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded truncate">
                              Ngoại thất ({bid.exteriorPhotos.length})
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPhotoModal({ open: true, bid, tab: 'INTERIOR' })}
                            className="relative h-24 rounded-xl overflow-hidden border border-slate-200"
                          >
                            <img
                              src={bid.interiorPhotos[0]}
                              alt="Nội thất"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute bottom-1 left-1 right-1 bg-sky-700/90 text-white text-[9px] font-bold px-1.5 py-0.5 rounded truncate">
                              Nội thất ({bid.interiorPhotos.length})
                            </span>
                          </button>
                        </div>

                        {topReview && (
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-[11px] text-slate-600">
                            <span className="font-bold text-slate-800">Đánh giá khách cũ:</span> "{topReview.comment}"
                          </div>
                        )}

                        {bid.status === 'PENDING' && tripStatus === 'OPEN_FOR_BIDS' ? (
                          <button
                            type="button"
                            onClick={() => handleSelectBidAndDeposit(bid)}
                            className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-xs"
                          >
                            Chọn xe {displayedPlate} & Đặt cọc {formatVND(bid.depositRequired)}
                          </button>
                        ) : bid.status === 'CANCELLED_REFUND' ? (
                          <div className="bg-slate-100 border border-slate-300 rounded-xl p-2.5 text-[11px] font-bold text-slate-600">
                            Chuyến đã hủy trước đó với xe này — Bạn có thể chọn các nhà xe khác bên trên.
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )
        ) : (
          /* ================= GIAO DIỆN NHÀ XE ĐỐI TÁC & TÀI XẾ ================= */
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 text-white rounded-xl px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-1.5 font-bold">
                <Wallet className="w-4 h-4 text-sky-400" />
                Ví ký quỹ: <strong className="text-emerald-400">{formatVND(PARTNER_ESCROW)}</strong>
              </span>
              <span className="flex items-center gap-1 text-sky-300 font-bold">
                <Award className="w-3.5 h-3.5" /> Uy tín 100/100
              </span>
            </div>

            {inTripAddons
              .filter((a) => a.status === 'PENDING_PARTNER')
              .map((addon) => (
                <div
                  key={addon.id}
                  className="bg-orange-50 border-2 border-orange-400 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="text-orange-950">
                    Khách xin thêm điểm: <strong>{addon.name}</strong> (+{addon.detourKm}km, chờ {addon.waitHours}h) →{' '}
                    <strong className="text-orange-700">+{formatVND(addon.fee)}</strong>
                    {addon.driverShare ? (
                      <>
                        {' '}
                        • Hoa hồng chia cho tài xế ~<strong className="text-emerald-700">+{formatVND(addon.driverShare)}</strong>
                      </>
                    ) : null}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePartnerApproveAddon(addon.id, true)}
                      className="px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-lg"
                    >
                      Chấp nhận
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePartnerApproveAddon(addon.id, false)}
                      className="px-3 py-1.5 bg-red-600 text-white font-bold rounded-lg"
                    >
                      Từ chối
                    </button>
                  </div>
                </div>
              ))}

            {cancelInfo && myBid && myBid.status === 'CANCELLED_REFUND' && (
              <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-3.5 text-xs text-red-900 space-y-1">
                <div className="text-sm font-black">
                  {cancelInfo.by === 'PARTNER'
                    ? `Bạn đã hủy nhận chuyến ${cancelInfo.tripCode}`
                    : cancelInfo.by === 'WEATHER'
                    ? `Chuyến ${cancelInfo.tripCode} hủy do thiên tai`
                    : `Khách đã hủy chuyến ${cancelInfo.tripCode}`}
                </div>
                <div>
                  <strong>Lý do:</strong> {cancelInfo.reason}
                </div>
                {cancelInfo.by === 'CUSTOMER' && cancelInfo.keptAmount > 0 && (
                  <div>Phần cọc khách bị giữ lại {formatVND(cancelInfo.keptAmount)} dùng để bồi thường cho nhà xe & tài xế.</div>
                )}
                {cancelInfo.by === 'PARTNER' && (
                  <div>Khách được hoàn 100% cọc. Việc hủy sau khi trúng thầu có thể bị trừ điểm uy tín theo chính sách.</div>
                )}
                {cancelInfo.by === 'WEATHER' && <div>Ký quỹ & điểm uy tín của bạn được bảo toàn.</div>}
              </div>
            )}

            {!showRealDetail && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black uppercase text-slate-800 flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-orange-600" />
                    Chuyến đang tìm xe ({boardJobs.length})
                  </h3>
                  <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px]">
                    {[
                      { id: 'NEAR', label: 'Gần tôi' },
                      { id: 'SOON', label: 'Đi sớm nhất' },
                      { id: 'PRICE', label: 'Giá cao' },
                    ].map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => setJobSort(o.id)}
                        className={`px-2.5 py-1 rounded-md font-bold ${
                          jobSort === o.id ? 'bg-orange-600 text-white' : 'text-slate-600'
                        }`}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 bg-white border border-slate-200 rounded-xl px-3 py-2">
                  Khoảng cách tính từ <strong>{DRIVER_GPS.label}</strong>. Mọi nhà xe thấy đủ giờ đón, điểm đón và khung giá như nhau.
                  <strong> Bỏ qua chuyến không bị trừ điểm</strong> — chỉ hủy sau khi đã trúng thầu mới bị xem xét uy tín.
                </p>

                {boardJobs.length === 0 && (
                  <div className="bg-white rounded-2xl border border-dashed border-slate-300 py-8 px-4 text-center text-xs text-slate-500">
                    Hiện không còn chuyến nào đang tìm xe.
                  </div>
                )}

                {boardJobs.map((job) => {
                  const hasVeh = partnerFleet.some((v) => v.seats === job.seats && isBiddable(v) && !vehicleConflictForJob(v, job));
                  const mockPrice = mockBids[job.id];
                  const hasBid = job.isReal ? !!myBid && myBid.status !== 'CANCELLED_REFUND' : !!mockPrice;
                  return (
                    <div
                      key={job.id}
                      className={`bg-white rounded-2xl p-3.5 space-y-2.5 shadow-xs ${
                        job.isReal ? 'border-2 border-orange-400' : 'border border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-black text-slate-900 truncate">
                            {job.pickupName} → {job.destName}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Cách bạn <strong className="text-sky-700">{job.distKm.toFixed(1)} km</strong> • Đón{' '}
                            <strong>{job.time}</strong> ngày {formatDateVi(job.startDate)}
                          </div>
                        </div>
                        {job.isReal && (
                          <span className="shrink-0 bg-orange-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                            MỚI
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                        <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800">
                          {VEHICLE_SPECS[job.seats].name}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">{job.mode}</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">{job.days} ngày</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">{job.pax} khách</span>
                      </div>
                      <div className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-1.5 text-xs">
                        <span className="text-slate-500 font-semibold">Khung giá</span>
                        <span className="font-black text-slate-900">
                          {formatVND(job.floor)} – {formatVND(job.ceiling)}
                        </span>
                      </div>

                      {hasBid ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" /> Đã báo giá{' '}
                            {formatVND(job.isReal ? myBid.totalPrice : mockPrice)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAcceptJob(job)}
                            className="px-3 py-1.5 border border-emerald-400 text-emerald-800 text-xs font-bold rounded-lg"
                          >
                            Xem / sửa
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {!hasVeh && (
                            <div className="text-[11px] font-bold text-red-600">
                              Gara chưa có xe {job.seats} chỗ đang Sẵn sàng.
                            </div>
                          )}
                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeclineJob(job.id)}
                              className="py-2.5 bg-white border-2 border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-black rounded-xl"
                            >
                              Bỏ qua
                            </button>
                            <button
                              type="button"
                              disabled={!hasVeh}
                              onClick={() => handleAcceptJob(job)}
                              className={`col-span-2 py-2.5 text-white text-xs font-black rounded-xl ${
                                hasVeh ? 'bg-orange-600 hover:bg-orange-700' : 'bg-slate-300 cursor-not-allowed'
                              }`}
                            >
                              Nhận chuyến & báo giá
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {declinedJobIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDeclinedJobIds([])}
                    className="w-full text-xs font-bold text-slate-500 hover:underline py-1"
                  >
                    Hiện lại {declinedJobIds.length} chuyến đã bỏ qua
                  </button>
                )}
              </div>
            )}

            {showRealDetail && !isWinner && (
              <button
                type="button"
                onClick={() => setPartnerFocus('LIST')}
                className="text-xs font-black text-sky-700 hover:underline"
              >
                ← Quay lại danh sách chuyến
              </button>
            )}
            {showRealDetail && (
              <div className="bg-white rounded-2xl border-2 border-orange-400 shadow-xs overflow-hidden">
                <div className="bg-orange-500 text-white px-3.5 py-2 flex items-center justify-between text-xs">
                  <span className="font-black uppercase tracking-wide">Chuyến {tripForm.tripCode}</span>
                  {tripStatus === 'OPEN_FOR_BIDS' ? (
                    <span
                      className={`font-black px-2 py-0.5 rounded-full ${
                        bidExpired
                          ? 'bg-slate-800 text-slate-200'
                          : remainingSec < 300
                          ? 'bg-red-700 text-white'
                          : 'bg-white/25 text-white'
                      }`}
                    >
                      {bidExpired ? 'Hết hạn báo giá' : `Còn ${countdownLabel}`}
                    </span>
                  ) : (
                    <span className="font-black px-2 py-0.5 rounded-full bg-white/25">
                      {TRIP_STATUS_LABEL[tripStatus]}
                    </span>
                  )}
                </div>
                <div className="p-3.5 space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-black text-slate-900">
                    <MapPin className="w-4 h-4 text-orange-600 shrink-0" />
                    <span className="truncate">
                      {pickupPoints[0]?.name.split(',')[0]} → {tripForm.destination.shortName}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800">
                      {VEHICLE_SPECS[tripForm.seats].name}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {formatDateVi(tripForm.startDate)} → {formatDateVi(tripForm.endDate)} ({billableDays} ngày tính giá)
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900">
                      Đón {tripForm.pickupTime} • Trả {tripForm.dropoffTime}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md ${
                        isLateDropoff ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {isLateDropoff ? 'Trả sau 22h: +1 ngày' : `Trả khách trước ${DROPOFF_LIMIT}`}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">{pricingBounds.totalKm} km</span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {tripForm.tripMode === 'ROUND_TRIP' ? 'Khứ hồi' : 'Một chiều'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {pickupPoints.length} điểm đón
                    </span>
                    {tripForm.requireVat && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">Xuất VAT</span>
                    )}
                    {pricingBounds.peakNotes.map((n) => (
                      <span key={n} className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900">
                        {n}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2 text-xs">
                    <span className="text-slate-500 font-semibold">Khung giá cho phép</span>
                    <span className="font-black text-slate-900">
                      {formatVND(pricingBounds.floorPrice)} – {formatVND(pricingBounds.ceilingPrice)}
                    </span>
                  </div>
                  {narrowAlleyAlert.isNarrow && (
                    <div className="flex items-start gap-2 bg-red-50 border border-red-300 rounded-xl p-2.5 text-xs text-red-900">
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Ngõ hẹp ~{narrowAlleyAlert.roadWidthM}m:</strong> {narrowAlleyAlert.safeParkingNote}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* KHU VỰC BÁO GIÁ & BẢN ĐỒ DẪN ĐƯỜNG NỘI BỘ KHI TRÚNG THẦU */}
            {showRealDetail &&
              (() => {
                if (tripStatus === 'CANCELLED') {
                  return (
                    <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-xs font-bold text-red-800">
                      Chuyến đã hủy do thiên tai. Ký quỹ & điểm tín nhiệm của bạn được bảo toàn.
                    </div>
                  );
                }
                if (tripStatus === 'CONFIRMED' || tripStatus === 'IN_PROGRESS') {
                  return myBid && myBid.status === 'SELECTED' ? (
                    <div className="space-y-3">
                      <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 space-y-2.5">
                        <div className="flex items-center gap-1.5 text-sm font-black text-emerald-800">
                          <CheckCircle2 className="w-5 h-5" /> Bạn đã trúng thầu! Hợp đồng điện tử đã phát hành
                        </div>
                        <p className="text-xs text-emerald-900">
                          Xe <strong>{myBid.vehicleModel}</strong> • BS <strong>{myBid.licensePlateFull}</strong> • Tổng{' '}
                          <strong>{formatVND(myBid.totalPrice + approvedAddonsTotal)}</strong>. Khách đã cọc{' '}
                          <strong>{formatVND(myBid.depositRequired)}</strong> • Thu nốt lúc trả khách:{' '}
                          <strong className="text-orange-700">
                            {formatVND(Math.max(0, myBid.totalPrice + approvedAddonsTotal - myBid.depositRequired))}
                          </strong>
                          .
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setContractModalOpen(true)}
                            className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black rounded-lg flex items-center justify-center gap-1.5"
                          >
                            <FileText className="w-4 h-4 text-sky-400" />
                            Xem Hợp đồng & In PDF (Khai thuế)
                          </button>
                          {tripStatus === 'CONFIRMED' && (
                            <button
                              type="button"
                              onClick={() => openCancel('PARTNER')}
                              className="px-3 py-2 bg-white border-2 border-red-300 text-red-700 text-xs font-black rounded-lg"
                            >
                              Hủy nhận chuyến
                            </button>
                          )}
                        </div>
                      </div>

                      <InternalLiveGpsMap
                        isUnlocked={true}
                        minutesToPickup={0}
                        onUnlockPreview={() => {}}
                        driverGps={driverLiveGps}
                        pickupPoints={pickupPoints}
                        addonStops={routeAddonStops}
                        destination={tripForm.destination}
                        selectedBid={myBid}
                        tripStatus={tripStatus}
                        tripArrivedAtDestination={tripArrivedAtDestination}
                        isSimulating={isSimulatingGps}
                        onToggleSimulate={() => setIsSimulatingGps((prev) => !prev)}
                        onRequestDeviceGps={handleUseDriverDeviceGps}
                        isPartnerView={true}
                        trackingToken={trackingToken}
                        onAdvanceStage={handleAdvanceDriverStage}
                      />
                    </div>
                  ) : (
                    <div className="bg-slate-100 border border-slate-200 rounded-2xl p-4 text-xs font-bold text-slate-600">
                      Khách đã chọn nhà xe khác cho chuyến này. Chuyến mới sẽ hiện tại đây.
                    </div>
                  );
                }
                if (myBid && myBid.status !== 'CANCELLED_REFUND') {
                  return (
                    <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 space-y-2">
                      <div className="flex items-center gap-1.5 text-sm font-black text-emerald-800">
                        <CheckCircle2 className="w-5 h-5" /> Đã gửi báo giá — chờ khách chọn
                      </div>
                      <div className="text-xs text-emerald-900">
                        <strong>{formatVND(myBid.totalPrice)}</strong> • {myBid.vehicleModel} • BS{' '}
                        <strong>{myBid.licensePlateFull}</strong> (Đời {myBid.manufactureYear})
                      </div>
                      {!bidExpired && (
                        <button
                          type="button"
                          onClick={() => {
                            setBids((prev) => prev.filter((b) => b.id !== myBidId));
                            setMyBidId(null);
                          }}
                          className="text-xs font-bold text-emerald-800 underline"
                        >
                          Sửa / gửi lại báo giá
                        </button>
                      )}
                    </div>
                  );
                }
                if (bidExpired) {
                  return (
                    <div className="bg-slate-100 border border-slate-200 rounded-2xl p-4 text-xs font-bold text-slate-600">
                      Đã hết 30 phút nhận báo giá cho chuyến này.
                    </div>
                  );
                }
                return (
                  <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3.5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black uppercase text-slate-800">
                          1. Chọn xe {tripForm.seats} chỗ để đấu thầu
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setBottomTab('FLEET');
                            setGarageView('VEHICLES');
                            openVehicleSheet('ADD');
                          }}
                          className="text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Thêm xe
                        </button>
                      </div>

                      {matchingVehicles.length === 0 ? (
                        <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                          Gara chưa có xe {tripForm.seats} chỗ. Bấm "Thêm xe" để đăng ký.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {matchingVehicles.map((veh) => {
                            const isSelected = selectedFleetVehicleId === veh.id;
                            const isAvailable = isBiddable(veh);
                            return (
                              <button
                                key={veh.id}
                                type="button"
                                onClick={() => handleSelectVehicleFromGarage(veh)}
                                className={`text-left p-2.5 rounded-xl border-2 flex items-center gap-2.5 transition ${
                                  isSelected
                                    ? 'border-sky-600 bg-sky-50'
                                    : isAvailable
                                    ? 'border-slate-200 bg-white hover:border-sky-400'
                                    : 'border-slate-200 bg-slate-50 opacity-60'
                                }`}
                              >
                                <img
                                  src={veh.exteriorPhoto}
                                  alt={veh.brandModel}
                                  className="w-14 h-12 rounded-lg object-cover shrink-0 border border-slate-200"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-xs font-black text-slate-900 truncate">{veh.brandModel}</span>
                                    {isSelected && <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />}
                                  </div>
                                  <div className="text-[10px] text-slate-600">
                                    <span className="font-mono font-black bg-amber-100 text-amber-950 px-1 rounded border border-amber-300">
                                      {veh.licensePlate}
                                    </span>{' '}
                                    • Đời {veh.manufactureYear} • TX {veh.driverAssigned}
                                  </div>
                                  {!isAvailable && (
                                    <div className="text-[10px] font-bold text-red-600">
                                      {getLockReason(veh)}
                                    </div>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {showAddVehicleModal && (
                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-2 text-xs">
                          <div className="font-black text-emerald-900">
                            Thêm xe {VEHICLE_SPECS[tripForm.seats].name} vào gara
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={newVehicleForm.brandModel}
                              onChange={(e) => setNewVehicleForm((p) => ({ ...p, brandModel: e.target.value }))}
                              placeholder="Hãng & mẫu xe *"
                              className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                            />
                            <input
                              type="text"
                              value={newVehicleForm.licensePlate}
                              onChange={(e) => setNewVehicleForm((p) => ({ ...p, licensePlate: e.target.value }))}
                              placeholder="Biển số * (29B-789.10)"
                              className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white font-mono uppercase"
                            />
                            <input
                              type="number"
                              value={newVehicleForm.manufactureYear}
                              onChange={(e) => setNewVehicleForm((p) => ({ ...p, manufactureYear: e.target.value }))}
                              placeholder="Đời xe"
                              className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                            />
                            <input
                              type="text"
                              value={newVehicleForm.driverAssigned}
                              onChange={(e) => setNewVehicleForm((p) => ({ ...p, driverAssigned: e.target.value }))}
                              placeholder="Tên tài xế"
                              className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                            />
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowAddVehicleModal(false)}
                              className="px-3 py-1 text-slate-600 font-semibold"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              onClick={handleAddVehicleToGarage}
                              className="px-3 py-1.5 bg-emerald-600 text-white font-bold rounded-lg"
                            >
                              Lưu & chọn xe này
                            </button>
                          </div>
                        </div>
                      )}

                      {selectedVeh && selectedVeh.seats === tripForm.seats && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {bidChecks.map((c) => (
                              <span
                                key={c.label}
                                className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                  c.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {c.ok ? '✓' : '✗'} {c.label}
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center gap-2">
                            {[partnerLivePhotoUrl, partnerExteriorPhotoUrl, partnerInteriorPhotoUrl].map((url, i) => (
                              <div key={i} className="relative">
                                {url ? (
                                  <img src={url} alt="Ảnh xe" className="w-14 h-11 object-cover rounded-lg border border-slate-200" />
                                ) : (
                                  <div className="w-14 h-11 rounded-lg bg-red-50 border border-red-200" />
                                )}
                                <span className="absolute bottom-0 left-0 right-0 bg-black/65 text-white text-[8px] font-bold text-center rounded-b-lg">
                                  {['Live', 'Ngoại', 'Nội'][i]}
                                </span>
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={handlePartnerMockLiveCamera}
                              className="ml-auto flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold"
                            >
                              <Camera className="w-3.5 h-3.5" /> Chụp lại ảnh live
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-black uppercase text-slate-800">2. Giá trọn gói (VNĐ)</h3>
                      <input
                        type="number"
                        value={partnerBidPrice}
                        onChange={(e) => setPartnerBidPrice(e.target.value)}
                        className={`w-full border-2 rounded-xl px-3 py-2.5 text-lg font-black text-orange-600 ${
                          priceOutOfRange ? 'border-red-400 bg-red-50' : 'border-slate-300'
                        }`}
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {quickPrices.map((q) => (
                          <button
                            key={q.label}
                            type="button"
                            onClick={() => setPartnerBidPrice(String(q.value))}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:border-orange-400 text-[11px] font-bold text-slate-700"
                          >
                            {q.label}: {formatVND(q.value)}
                          </button>
                        ))}
                      </div>
                      {priceOutOfRange ? (
                        <p className="text-[11px] font-bold text-red-600">
                          Giá phải nằm trong khung {formatVND(pricingBounds.floorPrice)} – {formatVND(pricingBounds.ceilingPrice)}.
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Khách đặt cọc {Math.round(pricingBounds.depositRate * 100)}% ≈{' '}
                          <strong>{formatVND((bidPriceNum || 0) * pricingBounds.depositRate)}</strong>
                          {pricingBounds.hasMajorHoliday ? ' (đã +10% dịp lễ lớn)' : ''}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handlePartnerSubmitBid}
                      className="w-full py-3.5 bg-orange-600 hover:bg-orange-700 text-white font-black text-sm uppercase rounded-xl"
                    >
                      Gửi báo giá {partnerBidPrice ? formatVND(bidPriceNum) : ''}
                    </button>
                  </div>
                );
              })()}

            {/* HÀNH TRÌNH & ĐIỂM ĐÓN (thu gọn) */}
            {showRealDetail && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs">
                <button
                  type="button"
                  onClick={() => setPartnerJourneyOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-4 py-3 text-xs font-black uppercase text-slate-800"
                >
                  <span className="flex items-center gap-1.5">
                    <Navigation className="w-4 h-4 text-sky-600" />
                    Chi tiết các điểm đón & trả khách ({pickupPoints.length})
                  </span>
                  {partnerJourneyOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {partnerJourneyOpen && (
                  <div className="px-4 pb-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      <span className="font-bold text-slate-800">
                        Điểm đến: {tripForm.destination.shortName} (đường ~{narrowAlleyAlert.roadWidthM}m)
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700">
                        Đã tích hợp bản đồ GPS nội bộ
                      </span>
                    </div>
                    {pickupPoints.map((pt, idx) => (
                      <div
                        key={pt.id}
                        className="flex items-center justify-between text-xs bg-slate-50 p-2 rounded-lg border border-slate-200"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-black text-sky-700 mr-1.5">
                            #{idx + 1} ({pt.eta})
                          </span>
                          <span className="font-semibold text-slate-800">{pt.name}</span>
                          <div className="text-[10px] text-slate-500">
                            {pt.contactName} • {pt.contactPhone}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPickupPoints((prev) =>
                              prev.map((item) => (item.id === pt.id ? { ...item, pickedUp: !item.pickedUp } : item))
                            )
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-bold shrink-0 ${
                            pt.pickedUp ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-white'
                          }`}
                        >
                          {pt.pickedUp ? '✓ Đã lên xe' : `Đón ${pt.passengers} khách`}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* THANH ĐIỀU HƯỚNG NỔI DƯỚI CÙNG (TRANG CHỦ • HOẠT ĐỘNG • THÔNG BÁO • CÁ NHÂN) */}
      <nav
        aria-label="Thanh điều hướng chính"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-md"
      >
        <div className={`travel-nav-surface bg-slate-900/95 backdrop-blur-md border border-slate-700 shadow-[0_10px_30px_rgba(0,0,0,0.45)] rounded-full p-1.5 grid ${activeAppRole === 'PARTNER' ? 'grid-cols-5' : 'grid-cols-4'} items-center`}>
          {(activeAppRole === 'PARTNER'
            ? [
                { id: 'HOME', label: 'Chuyến', icon: Truck, badge: boardJobs.length },
                { id: 'ACTIVITY', label: 'Đang chạy', icon: Navigation },
                { id: 'FLEET', label: 'Gara', icon: Car, badge: fleetStats.locked },
                { id: 'NOTIFICATIONS', label: 'Thông báo', icon: Bell, badge: unreadNotifCount },
                { id: 'PROFILE', label: 'Cá nhân', icon: User },
              ]
            : [
                { id: 'HOME', label: 'Trang chủ', icon: Home },
                { id: 'ACTIVITY', label: 'Hoạt động', icon: Clock },
                { id: 'NOTIFICATIONS', label: 'Thông báo', icon: Bell, badge: unreadNotifCount },
                { id: 'PROFILE', label: 'Cá nhân', icon: User },
              ]
          ).map((tab) => {
            const IconComp = tab.icon;
            const isActive = bottomTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setBottomTab(tab.id);
                  if (tab.id === 'PROFILE') setProfileSection('OVERVIEW');
                }}
                className={`relative flex flex-col items-center justify-center py-2 px-1 rounded-full transition-all ${
                  isActive
                    ? 'bg-gradient-to-b from-sky-900 to-indigo-900/90 text-cyan-200 shadow-inner border border-sky-700/80'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <div className="relative">
                  <IconComp
                    className={`w-5 h-5 transition-transform ${
                      isActive ? 'text-cyan-300 scale-105 stroke-[2.4]' : 'stroke-[2]'
                    }`}
                  />
                  {tab.badge > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[9px] font-black flex items-center justify-center">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[10px] mt-0.5 leading-none ${
                    isActive ? 'font-black text-cyan-200' : 'font-semibold text-slate-400'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* MÀN HÌNH ĐẶT CỌC: VÍ TRAVEL CAR HOẶC MÃ QR VIETQR */}
      {paymentBid && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl max-h-[95vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between rounded-t-3xl">
              <div>
                <h3 className="text-base font-black text-slate-900">Đặt cọc giữ chuyến</h3>
                <p className="text-[11px] text-slate-500">
                  {paymentBid.vehicleModel} • BS {maskLicensePlate(paymentBid.licensePlateFull)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClosePayment}
                disabled={paymentStep === 'CHECKING'}
                className="p-1.5 bg-slate-100 rounded-lg disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              <div
                className={`rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-between ${
                  paymentHoldSec < 120 ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-amber-50 text-amber-900 border border-amber-200'
                }`}
              >
                <span>Thanh toán trong thời gian giữ chỗ</span>
                <span className="font-mono text-base font-black">
                  {String(Math.floor(paymentHoldSec / 60)).padStart(2, '0')}:{String(paymentHoldSec % 60).padStart(2, '0')}
                </span>
              </div>

              <div className="text-center">
                <div className="text-[11px] text-slate-500 font-semibold">Số tiền đặt cọc</div>
                <div className="text-3xl font-black text-orange-600">{formatVND(depositAmount)}</div>
                <div className="text-[11px] text-slate-500">
                  {Math.round(pricingBounds.depositRate * 100)}% giá trọn gói {formatVND(paymentBid.totalPrice)}
                </div>
              </div>

              {/* Thanh toán nhanh 1 chạm bằng Ví TRAVEL CAR nếu đủ số dư */}
              {walletBalance >= depositAmount && (
                <div className="bg-sky-50 border-2 border-sky-400 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-sky-900 flex items-center gap-1.5">
                      <Wallet className="w-4 h-4 text-sky-600" />
                      Ví TRAVEL CAR (Số dư: {formatVND(walletBalance)})
                    </span>
                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                      Duyệt tức thì
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleConfirmDeposit('Ví TRAVEL CAR')}
                    disabled={paymentStep === 'CHECKING' || paymentHoldSec <= 0}
                    className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-black text-xs rounded-xl"
                  >
                    Thanh toán ngay bằng Ví TRAVEL CAR ({formatVND(depositAmount)})
                  </button>
                </div>
              )}

              <div className="flex flex-col items-center">
                <div className="bg-white border-4 border-emerald-500 rounded-2xl p-2.5 shadow-md">
                  {!qrFailed ? (
                    <img
                      src={qrUrl}
                      alt="Mã QR chuyển khoản đặt cọc"
                      className="w-56 h-56 object-contain"
                      onError={() => setQrFailed(true)}
                    />
                  ) : (
                    <div className="w-56 h-56 flex items-center justify-center text-center text-xs font-bold text-slate-500 p-4">
                      Không tải được mã QR. Vui lòng chuyển khoản theo thông tin bên dưới.
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-2 text-center">
                  Mở app ngân hàng → quét QR. Tiền cọc chuyển về tài khoản bảo vệ của sàn TRAVEL CAR.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl divide-y divide-slate-200 text-xs">
                {[
                  { k: 'bank', label: 'Ngân hàng', value: ADMIN_ACCOUNT.bankName },
                  { k: 'acc', label: 'Số tài khoản', value: ADMIN_ACCOUNT.accountNo },
                  { k: 'name', label: 'Chủ tài khoản', value: ADMIN_ACCOUNT.accountName },
                  { k: 'amt', label: 'Số tiền', value: String(depositAmount), display: formatVND(depositAmount) },
                  { k: 'content', label: 'Nội dung CK', value: transferContent },
                ].map((row) => (
                  <div key={row.k} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <div className="text-[10px] text-slate-500">{row.label}</div>
                      <div className="font-black text-slate-900 truncate">{row.display || row.value}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(row.k, row.value)}
                      className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-700"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedKey === row.k ? 'Đã chép ✓' : 'Chép'}
                    </button>
                  </div>
                ))}
              </div>

              {ADMIN_ACCOUNT_IS_DEMO && (
                <p className="text-[10px] font-bold text-red-600 text-center">
                  Tài khoản đang là DEMO — thay thông tin thật của sàn trong hằng số ADMIN_ACCOUNT.
                </p>
              )}

              <button
                type="button"
                onClick={() => handleConfirmDeposit('VietQR Ngân hàng')}
                disabled={paymentStep === 'CHECKING' || paymentHoldSec <= 0}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-black text-sm rounded-xl flex items-center justify-center gap-2"
              >
                {paymentStep === 'CHECKING' ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    Đang đối soát giao dịch...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" /> Tôi đã chuyển khoản VietQR
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MÀN HÌNH ĐẶT CHUYẾN THÀNH CÔNG */}
      {successBid && (
        <div className="fixed inset-0 z-50 bg-gradient-to-b from-emerald-500 via-emerald-400 to-sky-400 overflow-y-auto">
          <div className="min-h-full max-w-md mx-auto px-4 py-8 flex flex-col items-center text-center text-white">
            <div className="relative">
              <span className="absolute -top-2 -left-6 text-3xl animate-bounce">🎉</span>
              <span className="absolute top-2 -right-8 text-3xl animate-pulse">✨</span>
              <span className="absolute -bottom-1 -left-8 text-2xl animate-pulse">⭐</span>
              <span className="absolute bottom-0 -right-6 text-3xl animate-bounce">🎊</span>
              <div className="animate-bounce">
                <HappyCarIcon size={230} />
              </div>
            </div>
            <h2 className="text-2xl font-black mt-3 drop-shadow">Bạn đã đặt chuyến thành công!</h2>
            <div className="mt-2 inline-flex items-center gap-1.5 bg-white/25 rounded-full px-3.5 py-1.5 text-sm font-bold">
              <CheckCircle2 className="w-5 h-5" />
              Đã đặt cọc {formatVND(successBid.depositRequired)} — chuyến được giữ cho tài xế
            </div>
            <p className="text-xs mt-2 opacity-95">
              Mã chuyến {tripForm.tripCode}. Trước giờ đón 1 tiếng, bạn có thể theo dõi vị trí GPS xe trực tiếp trên bản đồ nội bộ.
            </p>

            <div className="w-full mt-5 text-left">
              <DriverCard
                bid={successBid}
                onOpenPhotos={(tab) => setPhotoModal({ open: true, bid: successBid, tab })}
                etaText={`Đón khách lúc ${tripForm.pickupTime} ngày ${formatDateVi(tripForm.startDate)} tại ${
                  (pickupPoints[0] && pickupPoints[0].name.split(',')[0]) || 'điểm đón'
                }`}
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setSuccessBid(null);
                setContractModalOpen(true);
              }}
              className="w-full mt-4 py-3.5 bg-slate-950 text-white font-black text-sm rounded-xl shadow flex items-center justify-center gap-2"
            >
              <FileText className="w-4 h-4 text-sky-400" />
              Xem Hợp đồng đặt xe & In PDF
            </button>
            <button
              type="button"
              onClick={() => setSuccessBid(null)}
              className="w-full mt-2 py-3 bg-white text-emerald-700 font-black text-sm rounded-xl shadow"
            >
              Về trang chủ chuyến đi của tôi
            </button>
            <button
              type="button"
              onClick={() => {
                setSuccessBid(null);
                openCancel('CUSTOMER');
              }}
              className="mt-2 text-xs font-bold text-white/90 underline"
            >
              Hủy chuyến
            </button>
          </div>
        </div>
      )}

      {/* MODAL HỢP ĐỒNG ĐẶT XE & VẬN CHUYỂN ĐIỆN TỬ */}
      {contractModalOpen && selectedBid && (() => {
        const approvedAddons = inTripAddons.filter((a) => a.status === 'APPROVED');
        const extraKm = approvedAddons.reduce((s, a) => s + a.detourKm, 0);
        const totalKmContract = pricingBounds.totalKm + extraKm;
        const addonsSum = approvedAddons.reduce((s, a) => s + a.fee, 0);
        const grandTotal = selectedBid.totalPrice + addonsSum;
        const remainingBalance = Math.max(0, grandTotal - selectedBid.depositRequired);
        const customerName =
          currentUser?.role === 'CUSTOMER'
            ? customerProfileForm.fullName || currentUser.name
            : pickupPoints[0]?.contactName || 'Đại diện Khách hàng';
        const customerPhone =
          currentUser?.role === 'CUSTOMER'
            ? customerProfileForm.phone || currentUser.phone
            : pickupPoints[0]?.contactPhone || '0901.222.333';

        return (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white w-full max-w-2xl rounded-t-3xl sm:rounded-3xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="bg-slate-950 text-white px-4 py-3.5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <Scale className="w-5 h-5 text-sky-400" />
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wide">
                      Hợp đồng vận chuyển điện tử • HĐĐT-{tripForm.tripCode}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Giá trị pháp lý xuất hóa đơn VAT & quyết toán thuế 2 chiều
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setContractModalOpen(false)}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs text-slate-800 bg-slate-50">
                <div className="bg-white border border-slate-300 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
                  <div className="text-center border-b border-slate-200 pb-3 space-y-1">
                    <div className="font-black uppercase text-slate-900">
                      CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                    </div>
                    <div className="font-bold text-slate-700">Độc lập - Tự do - Hạnh phúc</div>
                    <div className="text-sm sm:text-base font-black text-sky-900 uppercase pt-1">
                      HỢP ĐỒNG ĐẶT XE & VẬN CHUYỂN HÀNH KHÁCH DU LỊCH
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Mã hợp đồng: <strong className="text-slate-900">HĐĐT-{tripForm.tripCode}</strong> • Trạng thái:{' '}
                      <span className="text-emerald-700 font-bold">Đã xác nhận đặt cọc</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                      <div className="font-black text-sky-800 uppercase text-[11px]">
                        BÊN A: KHÁCH HÀNG THUÊ XE
                      </div>
                      <div>
                        Họ tên / Đại diện: <strong>{customerName}</strong>
                      </div>
                      <div>
                        Số điện thoại: <strong>{customerPhone}</strong>
                      </div>
                      <div>
                        Hóa đơn đỏ VAT:{' '}
                        <strong>{tripForm.requireVat ? 'Có xuất hóa đơn GTGT (8%)' : 'Không lấy hóa đơn'}</strong>
                      </div>
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1">
                      <div className="font-black text-orange-800 uppercase text-[11px]">
                        BÊN B: ĐƠN VỊ VẬN TẢI (NHÀ XE)
                      </div>
                      <div>
                        Đơn vị: <strong>{selectedBid.partnerName}</strong>
                      </div>
                      <div>
                        Tài xế: <strong>{selectedBid.driverName}</strong> ({selectedBid.driverPhone})
                      </div>
                      <div>
                        Xe cam kết: <strong>{selectedBid.vehicleModel}</strong> (Đời {selectedBid.manufactureYear})
                      </div>
                      <div>
                        Biển kiểm soát:{' '}
                        <span className="font-mono font-black bg-amber-100 border border-amber-400 px-1.5 py-0.5 rounded text-amber-950">
                          {selectedBid.licensePlateFull}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-black text-slate-900 uppercase">
                      Điều 1: Chi tiết hành trình & Cự ly vận chuyển
                    </div>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                      <div className="flex justify-between gap-2 px-3 py-2 bg-white">
                        <span className="text-slate-500">Hình thức & Thời gian:</span>
                        <span className="font-bold text-right">
                          {tripForm.tripMode === 'ROUND_TRIP' ? 'Khứ hồi' : 'Một chiều'} • {billableDays} ngày (
                          {formatDateVi(tripForm.startDate)} → {formatDateVi(tripForm.endDate)})
                        </span>
                      </div>
                      <div className="flex justify-between gap-2 px-3 py-2 bg-white">
                        <span className="text-slate-500">Giờ đón – Giờ trả:</span>
                        <span className="font-bold text-right">
                          Đón {tripForm.pickupTime} • Trả dự kiến {tripForm.dropoffTime}
                        </span>
                      </div>
                      <div className="px-3 py-2 bg-white space-y-1">
                        <div className="text-slate-500">Điểm đón khách ({pickupPoints.length} điểm):</div>
                        {pickupPoints.map((pt, i) => (
                          <div key={pt.id} className="font-semibold text-slate-800 pl-2">
                            • Điểm #{i + 1} ({pt.eta}): {pt.name}
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-between gap-2 px-3 py-2 bg-white">
                        <span className="text-slate-500">Điểm đến / Trả khách:</span>
                        <span className="font-bold text-right">{tripForm.destination.name}</span>
                      </div>
                      <div className="flex justify-between gap-2 px-3 py-2 bg-sky-50">
                        <span className="font-bold text-sky-900">Tổng quãng đường (Km):</span>
                        <span className="font-black text-sky-900">
                          {totalKmContract} km{' '}
                          <span className="font-normal text-[11px]">
                            (Gốc {pricingBounds.totalKm} km{extraKm > 0 ? ` + Phát sinh ${extraKm} km` : ''})
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-black text-slate-900 uppercase">
                      Điều 2: Giá trị hợp đồng, Tiền cọc & Thanh toán lúc trả khách
                    </div>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                      <div className="flex justify-between gap-2 px-3 py-2 bg-white">
                        <span>Giá cước vận chuyển trọn gói ({pricingBounds.totalKm} km)</span>
                        <span className="font-bold">{formatVND(selectedBid.totalPrice)}</span>
                      </div>

                      {approvedAddons.length > 0 ? (
                        approvedAddons.map((ad, idx) => (
                          <div key={ad.id} className="flex justify-between gap-2 px-3 py-2 bg-orange-50/50">
                            <span>
                              Phát sinh #{idx + 1}: {ad.name} (+{ad.detourKm}km, chờ {ad.waitHours}h)
                            </span>
                            <span className="font-bold text-orange-700">+{formatVND(ad.fee)}</span>
                          </div>
                        ))
                      ) : (
                        <div className="flex justify-between gap-2 px-3 py-2 bg-white text-slate-500">
                          <span>Phụ phí phát sinh dọc đường đã duyệt</span>
                          <span>0đ</span>
                        </div>
                      )}

                      <div className="flex justify-between gap-2 px-3 py-2.5 bg-slate-100 font-black text-slate-900">
                        <span>TỔNG GIÁ TIỀN HỢP ĐỒNG</span>
                        <span className="text-sm">{formatVND(grandTotal)}</span>
                      </div>

                      <div className="flex justify-between gap-2 px-3 py-2 bg-emerald-50 text-emerald-800 font-bold">
                        <span>Đã đặt cọc qua sàn TRAVEL CAR (Đã xác nhận)</span>
                        <span>- {formatVND(selectedBid.depositRequired)}</span>
                      </div>

                      <div className="flex justify-between items-center gap-2 px-3 py-3 bg-orange-50 border-t-2 border-orange-300">
                        <div>
                          <div className="font-black text-orange-950 uppercase">
                            CẦN THANH TOÁN NỐT LÚC TRẢ KHÁCH
                          </div>
                          <div className="text-[10px] text-orange-800">
                            Thanh toán trực tiếp cho tài xế / nhà xe khi kết thúc hành trình
                          </div>
                        </div>
                        <span className="text-lg font-black text-orange-600">{formatVND(remainingBalance)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3 text-[11px] text-slate-700 space-y-1">
                    <div className="font-black text-sky-900">Điều khoản bảo vệ pháp lý & Xuất hóa đơn thuế:</div>
                    <p>
                      • Hợp đồng điện tử được xác thực tự động ngay tại thời điểm đặt cọc thành công, làm căn cứ pháp
                      lý để Bên B xuất hóa đơn điện tử GTGT với Cơ quan Thuế và bảo vệ quyền lợi của Bên A.
                    </p>
                    <p>
                      • Bên B cam kết thực hiện đúng biển số xe, đời xe và lộ trình đã ký; nếu tự ý thay đổi xe không
                      đạt cam kết sẽ bị trích ví ký quỹ bồi thường cho Bên A.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1 text-center">
                    <div className="border border-dashed border-emerald-400 bg-emerald-50/40 rounded-xl p-2.5">
                      <div className="font-black text-[11px] text-slate-700">BÊN A (KHÁCH HÀNG)</div>
                      <div className="mt-1 inline-block px-2 py-0.5 bg-emerald-600 text-white text-[10px] font-black rounded">
                        ✓ ĐÃ XÁC THỰC & ĐẶT CỌC
                      </div>
                      <div className="text-[11px] font-bold mt-1">{customerName}</div>
                    </div>
                    <div className="border border-dashed border-sky-400 bg-sky-50/40 rounded-xl p-2.5">
                      <div className="font-black text-[11px] text-slate-700">BÊN B (NHÀ XE VẬN TẢI)</div>
                      <div className="mt-1 inline-block px-2 py-0.5 bg-sky-600 text-white text-[10px] font-black rounded">
                        ✓ ĐÃ KÝ SỐ NHẬN CHUYẾN
                      </div>
                      <div className="text-[11px] font-bold mt-1">{selectedBid.partnerName}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white border-t border-slate-200 px-4 py-3 grid grid-cols-2 gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handlePrintContract(selectedBid)}
                  className="py-3 bg-sky-600 hover:bg-sky-700 text-white font-black text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Printer className="w-4 h-4" />
                  In / Xuất file PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadContractFile(selectedBid)}
                  className="py-3 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  Tải hợp đồng về máy
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* HỘP THOẠI HỦY CHUYẾN */}
      {cancelModal.open && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl max-h-[95vh] overflow-y-auto p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                {cancelModal.by === 'PARTNER' ? 'Hủy nhận chuyến' : 'Hủy chuyến'} {tripForm.tripCode}
              </h3>
              <button
                type="button"
                onClick={() => setCancelModal({ open: false, by: null })}
                className="p-1.5 bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {cancelModal.by === 'CUSTOMER'
                ? 'Sau khi hủy, tiền hoàn cọc sẽ cộng vào Ví TRAVEL CAR và hệ thống mở lại danh sách nhà xe để bạn chọn xe khác.'
                : 'Vui lòng cho biết lý do — lý do sẽ được gửi tới khách hàng của chuyến.'}
            </p>

            <div className="space-y-1.5">
              {cancelList.map((r) => (
                <label
                  key={r.id}
                  className={`flex items-start gap-2 p-2.5 rounded-xl border text-sm cursor-pointer ${
                    cancelReasonId === r.id ? 'border-red-400 bg-red-50' : 'border-slate-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="cancelReason"
                    checked={cancelReasonId === r.id}
                    onChange={() => {
                      setCancelReasonId(r.id);
                      setCancelError('');
                    }}
                    className="mt-0.5"
                  />
                  <span className="font-semibold text-slate-800">{r.label}</span>
                </label>
              ))}
            </div>

            {cancelReasonId === 'OTHER' && (
              <textarea
                value={cancelNote}
                onChange={(e) => setCancelNote(e.target.value)}
                rows={3}
                placeholder="Ghi rõ lý do hủy chuyến..."
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            )}

            {cancelModal.by === 'CUSTOMER' && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1">
                <div className="font-black">Chính sách hoàn cọc</div>
                {CANCEL_POLICY.map((t) => (
                  <div key={t.minHours}>
                    • {t.label}: hoàn <strong>{t.refundPct}%</strong>
                  </div>
                ))}
                <div>• Nhà xe/tài xế yêu cầu hủy, hoặc thiên tai: hoàn 100%.</div>
                {cancelPreview && (
                  <div className="pt-1 mt-1 border-t border-amber-200 font-black text-amber-950">
                    Với lý do này: hoàn {cancelPreview.pct}% = {formatVND((cancelDeposit * cancelPreview.pct) / 100)}
                  </div>
                )}
              </div>
            )}
            {cancelModal.by === 'PARTNER' && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-900">
                Khách được hoàn 100% cọc. Hủy sau khi đã trúng thầu có thể bị trừ điểm uy tín theo chính sách của sàn.
              </div>
            )}

            {cancelError && <div className="text-xs font-bold text-red-600">{cancelError}</div>}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCancelModal({ open: false, by: null })}
                className="py-3 bg-slate-100 text-slate-800 font-black text-sm rounded-xl"
              >
                Giữ chuyến
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="py-3 bg-red-600 hover:bg-red-700 text-white font-black text-sm rounded-xl"
              >
                Xác nhận hủy & chọn xe khác
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TỜ BÁO GIÁ NHANH CHO CÁC CHUYẾN KHÁC TRONG BẢNG */}
      {mockSheet && mockSheetJob && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl max-h-[95vh] overflow-y-auto p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">
                {mockSheetJob.pickupName} → {mockSheetJob.destName}
              </h3>
              <button type="button" onClick={() => setMockSheet(null)} className="p-1.5 bg-slate-100 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs font-black uppercase text-slate-700">1. Chọn xe {mockSheetJob.seats} chỗ</div>
            <div className="space-y-1.5">
              {partnerFleet
                .filter((v) => v.seats === mockSheetJob.seats && isBiddable(v) && !vehicleConflictForJob(v, mockSheetJob))
                .map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setMockSheet((p) => ({ ...p, vehId: v.id }))}
                    className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl border-2 ${
                      mockSheet.vehId === v.id ? 'border-sky-600 bg-sky-50' : 'border-slate-200'
                    }`}
                  >
                    <BrandBadge model={v.brandModel} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-black truncate">{v.brandModel}</div>
                      <div className="text-[10px] text-slate-500">
                        {v.licensePlate} • Đời {v.manufactureYear} • TX {v.driverAssigned}
                      </div>
                    </div>
                    {mockSheet.vehId === v.id && <CheckCircle2 className="w-4 h-4 text-sky-600" />}
                  </button>
                ))}
            </div>
            <div className="text-xs font-black uppercase text-slate-700">2. Giá trọn gói</div>
            <input
              type="number"
              value={mockSheet.price}
              onChange={(e) => setMockSheet((p) => ({ ...p, price: e.target.value }))}
              className="w-full border-2 border-slate-300 rounded-xl px-3 py-2.5 text-lg font-black text-orange-600"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Giá sàn', v: mockSheetJob.floor },
                { label: 'Cạnh tranh', v: Math.round((mockSheetJob.floor * 1.08) / 10000) * 10000 },
                { label: 'Trung bình', v: Math.round((mockSheetJob.floor + mockSheetJob.ceiling) / 2 / 10000) * 10000 },
              ].map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => setMockSheet((p) => ({ ...p, price: String(q.v) }))}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-700"
                >
                  {q.label}: {formatVND(q.v)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSubmitMockBid}
              className="w-full py-3.5 bg-orange-600 hover:bg-orange-700 text-white font-black text-sm uppercase rounded-xl"
            >
              Gửi báo giá {formatVND(Number(mockSheet.price) || 0)}
            </button>
          </div>
        </div>
      )}

      {/* CHI TIẾT ĐỊA ĐIỂM ĐỐI TÁC (VUỐT ẢNH) */}
      {placeDetail && (
        <PlaceDetailSheet
          place={placeDetail}
          added={addedPlaceIds.includes(placeDetail.id)}
          canCancel={cancellablePlaceIds.includes(placeDetail.id)}
          onAdd={handleAddPlaceToTrip}
          onRemove={handleRemovePlaceFromTrip}
          onClose={() => setPlaceDetailId(null)}
          pax={pickupPoints.reduce((sum, p) => sum + (Number(p.passengers) || 0), 0)}
        />
      )}

      {/* CHỈ ĐƯỜNG VÀO ĐỊA ĐIỂM TRÊN BẢN ĐỒ NỘI BỘ */}
      {navStop && navPlace && (
        <PlaceNavMap
          from={DRIVER_GPS}
          to={{ lat: navPlace.lat, lng: navPlace.lng }}
          placeName={navPlace.name}
          onArrived={() => handleArrivedAtPlace(navStop)}
          onClose={() => setNavStopId(null)}
        />
      )}

      {biometricOfferEl}
      {enrollScanEl}

      {locationPicker && (
        <OpenStreetMapLocationPicker
          title={locationPicker.title}
          initialLocation={locationPicker.initialLocation}
          onCancel={() => setLocationPicker(null)}
          onSelect={handleSelectMapLocation}
        />
      )}

      {/* SHEET THÊM / SỬA XE TRONG GARA */}
      {vehicleSheet && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl max-h-[95vh] overflow-y-auto p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                {vehicleSheet.mode === 'EDIT' ? 'Sửa thông tin xe' : 'Thêm xe vào gara'}
              </h3>
              <button type="button" onClick={() => setVehicleSheet(null)} className="p-1.5 bg-slate-100 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-0.5">
                <span className="font-bold text-slate-600">Phân khúc</span>
                <select
                  value={vehicleSheet.draft.seats}
                  onChange={(e) => setVehicleDraft({ seats: Number(e.target.value), driverId: '' })}
                  className="w-full border border-slate-300 rounded-lg px-2 py-2 bg-white font-bold"
                >
                  {Object.entries(VEHICLE_SPECS).map(([sv, sp]) => (
                    <option key={sv} value={sv}>
                      {sp.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="font-bold text-slate-600">Đời xe</span>
                <input
                  type="number"
                  value={vehicleSheet.draft.manufactureYear}
                  onChange={(e) => setVehicleDraft({ manufactureYear: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2 py-2 font-bold"
                />
              </label>
              <label className="col-span-2 space-y-0.5">
                <span className="font-bold text-slate-600">Hãng & mẫu xe *</span>
                <input
                  type="text"
                  value={vehicleSheet.draft.brandModel}
                  onChange={(e) => setVehicleDraft({ brandModel: e.target.value })}
                  placeholder="VD: Hyundai Solati H350 2025"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2"
                />
              </label>
              <label className="col-span-2 space-y-0.5">
                <span className="font-bold text-slate-600">Biển số *</span>
                <input
                  type="text"
                  value={vehicleSheet.draft.licensePlate}
                  onChange={(e) => setVehicleDraft({ licensePlate: e.target.value })}
                  placeholder="VD: 29B-789.10"
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono font-black uppercase"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-black uppercase text-slate-700">Ảnh thực tế để khách xem</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { field: 'livePhoto', label: 'Ảnh xe thực tế' },
                  { field: 'exteriorPhoto', label: 'Ngoại thất' },
                  { field: 'interiorPhoto', label: 'Nội thất' },
                ].map(({ field, label }) => (
                  <label key={field} className="min-w-0 space-y-1">
                    <span className="block truncate text-[10px] font-bold text-slate-600">{label}</span>
                    <div className="h-16 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                      {vehicleSheet.draft[field] ? (
                        <img
                          src={vehicleSheet.draft[field]}
                          alt={`${label} xe`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[9px] font-bold text-slate-400">
                          Chưa có ảnh
                        </div>
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => {
                        const file = event.target.files && event.target.files[0];
                        event.target.value = '';
                        handleVehiclePhotoUpload(field, file);
                      }}
                      className="w-full text-[9px] text-slate-600 file:mr-1 file:rounded-md file:border-0 file:bg-sky-50 file:px-1.5 file:py-1 file:font-bold file:text-sky-700"
                      aria-label={`Tải ${label.toLowerCase()}`}
                    />
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-slate-500">
                Chọn ảnh JPG, PNG hoặc WebP (tối đa 15 MB). Ảnh được nén trước khi lưu vào phiên demo; ảnh ngoại thất và nội thất sẽ hiện trong báo giá khách xem.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-black uppercase text-slate-700">Hạn giấy tờ xe *</div>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                {Object.keys(DOC_LABELS).map((k) => (
                  <label key={k} className="space-y-0.5">
                    <span className="font-bold text-slate-600">{DOC_LABELS[k]}</span>
                    <input
                      type="date"
                      value={vehicleSheet.draft[k]}
                      onChange={(e) => setVehicleDraft({ [k]: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-1.5 py-2 text-[11px]"
                    />
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-slate-500">
                Giấy tờ hết hạn thì xe tự bị khóa, không thể đấu thầu. Còn dưới {DOC_SOON_DAYS} ngày sẽ được cảnh báo vàng.
              </p>
            </div>

            <div className="space-y-1">
              <div className="text-xs font-black uppercase text-slate-700">Tài xế phụ trách *</div>
              <select
                value={vehicleSheet.draft.driverId}
                onChange={(e) => setVehicleDraft({ driverId: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white"
              >
                <option value="">— Chọn tài xế —</option>
                {partnerDrivers.map((drv) => {
                  const assignedCount = partnerFleet.filter(
                    (v) => v.driverId === drv.id && v.id !== vehicleSheet.draft.id
                  ).length;
                  const expired = daysUntil(drv.licenseExpiry) < 0;
                  const lowClass = !licenseCovers(drv.licenseClass, Number(vehicleSheet.draft.seats));
                  const atCapacity = assignedCount >= 3;
                  const note = expired
                    ? ' • bằng hết hạn'
                    : lowClass
                    ? ' • không đủ hạng bằng'
                    : atCapacity
                    ? ' • đã đủ 3 xe'
                    : assignedCount
                    ? ` • đang lái ${assignedCount} xe`
                    : '';
                  return (
                    <option key={drv.id} value={drv.id} disabled={expired || lowClass || atCapacity}>
                      {drv.name} (hạng {drv.licenseClass}){note}
                    </option>
                  );
                })}
              </select>
              <p className="text-[10px] text-slate-500">
                Tài xế có thể phụ trách tối đa 3 xe. Xe {vehicleSheet.draft.seats} chỗ cần bằng hạng {requiredLicenseClass(Number(vehicleSheet.draft.seats))} trở lên.
              </p>
            </div>

            {sheetError && <div className="text-xs font-bold text-red-600">{sheetError}</div>}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVehicleSheet(null)}
                className="py-3 bg-slate-100 text-slate-800 font-black text-sm rounded-xl"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSaveVehicle}
                className="py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl"
              >
                Lưu xe
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHEET THÊM / SỬA TÀI XẾ */}
      {driverSheet && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl max-h-[95vh] overflow-y-auto p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900">
                {driverSheet.mode === 'EDIT' ? 'Sửa thông tin tài xế' : 'Thêm tài xế'}
              </h3>
              <button type="button" onClick={() => setDriverSheet(null)} className="p-1.5 bg-slate-100 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={driverSheet.draft.name}
              onChange={(e) => setDriverDraft({ name: e.target.value })}
              placeholder="Họ và tên *"
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm"
            />
            <input
              type="tel"
              value={driverSheet.draft.phone}
              onChange={(e) => setDriverDraft({ phone: e.target.value })}
              placeholder="Số điện thoại *"
              className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="space-y-0.5">
                <span className="font-bold text-slate-600">Hạng bằng lái</span>
                <select
                  value={driverSheet.draft.licenseClass}
                  onChange={(e) => setDriverDraft({ licenseClass: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2 py-2 bg-white font-bold"
                >
                  {LICENSE_CLASSES.map((c) => (
                    <option key={c} value={c}>
                      Hạng {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="font-bold text-slate-600">Hạn bằng lái *</span>
                <input
                  type="date"
                  value={driverSheet.draft.licenseExpiry}
                  onChange={(e) => setDriverDraft({ licenseExpiry: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2 py-2"
                />
              </label>
            </div>
            <div className="space-y-1">
              <span className="block text-xs font-bold text-slate-600">Ảnh bằng lái</span>
              <label className="flex items-center gap-3 rounded-xl border border-slate-200 p-2">
                <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                  {driverSheet.draft.licensePhoto ? (
                    <img src={driverSheet.draft.licensePhoto} alt="Ảnh bằng lái tài xế" className="h-full w-full object-cover" />
                  ) : (
                    <span className="px-1 text-center text-[10px] font-semibold text-slate-500">Chưa có ảnh</span>
                  )}
                </div>
                <span className="text-xs font-bold text-sky-800">Chụp ảnh hoặc chọn từ thiết bị</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(event) => {
                    const file = event.target.files && event.target.files[0];
                    event.target.value = '';
                    void handleDriverLicensePhotoUpload(file);
                  }}
                  className="sr-only"
                  aria-label="Chụp hoặc tải ảnh bằng lái"
                />
              </label>
              <p className="text-[10px] text-slate-500">Ảnh JPG, PNG hoặc WebP (tối đa 15 MB), được nén và lưu trong phiên demo.</p>
            </div>
            <p className="text-[10px] text-slate-500">
              Ảnh khuôn mặt tài xế sẽ lấy từ hồ sơ xác thực; hiện đang dùng avatar minh họa.
            </p>
            {sheetError && <div className="text-xs font-bold text-red-600">{sheetError}</div>}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDriverSheet(null)}
                className="py-3 bg-slate-100 text-slate-800 font-black text-sm rounded-xl"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSaveDriver}
                className="py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm rounded-xl"
              >
                Lưu tài xế
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL XEM PHÓNG TO ẢNH TRỰC TIẾP, NGOẠI THẤT & NỘI THẤT XE */}
      {photoModal.open && photoModal.bid && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 text-white rounded-2xl max-w-lg w-full overflow-hidden border border-slate-700">
            <div className="p-3.5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black">
                  {photoModal.bid.vehicleModel} • Đời {photoModal.bid.manufactureYear}
                </h4>
                <p className="text-[11px] text-amber-300 font-mono font-bold">
                  Biển số:{' '}
                  {photoModal.bid.status === 'SELECTED'
                    ? photoModal.bid.licensePlateFull
                    : maskLicensePlate(photoModal.bid.licensePlateFull)}{' '}
                  • {photoModal.bid.partnerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModal({ open: false, bid: null, tab: 'LIVE' })}
                className="p-1.5 bg-slate-800 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex p-2 gap-1.5 bg-slate-950">
              <button
                type="button"
                onClick={() => setPhotoModal((prev) => ({ ...prev, tab: 'LIVE' }))}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${
                  photoModal.tab === 'LIVE' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                }`}
              >
                Ảnh trực tiếp
              </button>
              <button
                type="button"
                onClick={() => setPhotoModal((prev) => ({ ...prev, tab: 'EXTERIOR' }))}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${
                  photoModal.tab === 'EXTERIOR' ? 'bg-sky-600 text-white' : 'text-slate-400'
                }`}
              >
                Ngoại thất ({photoModal.bid.exteriorPhotos.length})
              </button>
              <button
                type="button"
                onClick={() => setPhotoModal((prev) => ({ ...prev, tab: 'INTERIOR' }))}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold ${
                  photoModal.tab === 'INTERIOR' ? 'bg-sky-600 text-white' : 'text-slate-400'
                }`}
              >
                Nội thất ({photoModal.bid.interiorPhotos.length})
              </button>
            </div>

            <div className="p-3 space-y-2 max-h-96 overflow-y-auto">
              {(photoModal.tab === 'LIVE'
                ? [photoModal.bid.liveCapturePhoto]
                : photoModal.tab === 'EXTERIOR'
                ? photoModal.bid.exteriorPhotos
                : photoModal.bid.interiorPhotos
              ).map((url, idx) => (
                <img
                  key={idx}
                  src={url}
                  alt="Ảnh xe thực tế"
                  className="w-full h-56 object-cover rounded-xl border border-slate-700"
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ===================== KHUNG IPHONE (BẢN DÙNG THỬ) =====================
// Trên máy tính: hiển thị app trong khung iPhone 390x844. Trên điện thoại thật (< 500px): hiển thị toàn màn hình.
const PHONE_W = 390;
const PHONE_H = 844;
const BEZEL = 12;

const PHONE_CSS = `
.phone-screen .min-h-screen{min-height:100% !important}
.phone-screen .travel-header{padding-top:62px !important}
.phone-screen .auth-shell{padding-top:0 !important}
.phone-screen .auth-hero{padding-top:62px !important}
.phone-screen .max-h-\\[92vh\\]{max-height:92% !important}
.phone-screen .max-h-\\[95vh\\]{max-height:95% !important}
.phone-screen .sm\\:items-center{align-items:flex-end !important}
.phone-screen .sm\\:p-4{padding:0 !important}
.phone-screen .sm\\:p-5{padding:1rem !important}
.phone-screen .sm\\:rounded-3xl{border-bottom-left-radius:0 !important;border-bottom-right-radius:0 !important}
.phone-screen .sm\\:grid-cols-2,.phone-screen .sm\\:grid-cols-3{grid-template-columns:repeat(1,minmax(0,1fr)) !important}
.phone-screen .sm\\:grid-cols-4{grid-template-columns:repeat(2,minmax(0,1fr)) !important}
.phone-screen .sm\\:grid-cols-6{grid-template-columns:repeat(3,minmax(0,1fr)) !important}
.phone-screen .sm\\:block{display:none !important}
.phone-screen .sm\\:text-base{font-size:.875rem !important;line-height:1.25rem !important}
.phone-screen .sm\\:text-lg{font-size:1rem !important;line-height:1.5rem !important}
.phone-screen .sm\\:h-80{height:18rem !important}
.phone-screen nav{padding-bottom:18px !important}
.phone-scroll{scrollbar-width:none;-webkit-overflow-scrolling:touch}
.phone-scroll::-webkit-scrollbar{display:none}
`;

function PhoneStatusBar() {
  return (
    <div
      className="phone-status-bar pointer-events-none absolute inset-x-0 top-0 z-[80] flex items-center justify-between px-7 text-white"
      style={{ height: 50, paddingTop: 6 }}
    >
      <span className="text-[15px] font-semibold tracking-tight">9:41</span>
      <div className="flex items-center gap-1.5">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="#ffffff" aria-hidden="true">
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="10" y="3" width="3" height="9" rx="1" />
          <rect x="15" y="0" width="3" height="12" rx="1" />
        </svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M1.5 4.5 Q8 -1 14.5 4.5" />
          <path d="M4 7.2 Q8 3.8 12 7.2" />
          <circle cx="8" cy="10" r="1.2" fill="#ffffff" stroke="none" />
        </svg>
        <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true">
          <rect x="0.5" y="0.5" width="22" height="11" rx="3.5" fill="none" stroke="#ffffff" opacity="0.5" />
          <rect x="2" y="2" width="19" height="8" rx="2.2" fill="#ffffff" />
          <rect x="23.5" y="4" width="2" height="4" rx="1" fill="#ffffff" opacity="0.5" />
        </svg>
      </div>
    </div>
  );
}

function PhoneFrame({ children }) {
  const [vp, setVp] = useState({ w: 1200, h: 900 });
  useEffect(() => {
    const fit = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // Điện thoại thật: bỏ khung, chạy toàn màn hình
  if (vp.w < 500) return children;

  const totalW = PHONE_W + BEZEL * 2;
  const totalH = PHONE_H + BEZEL * 2;
  const scale = Math.min(1, (vp.h - 56) / totalH, (vp.w - 16) / totalW);

  return (
    <div className="travel-demo-stage min-h-screen flex flex-col items-center justify-start py-4 bg-gradient-to-b from-slate-200 to-slate-300">
      <style>{PHONE_CSS}</style>
      <div style={{ width: totalW * scale, height: totalH * scale }}>
        <div style={{ width: totalW, height: totalH, transform: `scale(${scale})`, transformOrigin: 'top left' }} className="relative">
          {/* nút cạnh máy */}
          <div className="absolute rounded-l bg-slate-800" style={{ left: -3, top: 120, width: 3, height: 30 }} />
          <div className="absolute rounded-l bg-slate-800" style={{ left: -3, top: 170, width: 3, height: 56 }} />
          <div className="absolute rounded-l bg-slate-800" style={{ left: -3, top: 240, width: 3, height: 56 }} />
          <div className="absolute rounded-r bg-slate-800" style={{ right: -3, top: 190, width: 3, height: 86 }} />

          {/* thân máy */}
          <div
            className="w-full h-full bg-black shadow-2xl"
            style={{ borderRadius: 62, padding: BEZEL, boxShadow: '0 30px 60px rgba(15,23,42,0.35), inset 0 0 0 2px #1e293b' }}
          >
            {/* màn hình: transform => phần tử fixed bên trong bám theo khung này */}
            <div
              className="phone-screen relative w-full h-full overflow-hidden bg-slate-950 flex flex-col"
              style={{ borderRadius: 50, transform: 'translateZ(0)' }}
            >
              <PhoneStatusBar />
              <div className="phone-scroll flex-1 overflow-y-auto overflow-x-hidden relative">{children}</div>

              {/* Dynamic Island */}
              <div
                className="absolute bg-black rounded-full pointer-events-none"
                style={{ top: 11, left: '50%', width: 118, height: 34, marginLeft: -59, zIndex: 90 }}
              />
              {/* thanh Home */}
              <div
                className="absolute rounded-full pointer-events-none bg-slate-900/80"
                style={{ bottom: 8, left: '50%', width: 134, height: 5, marginLeft: -67, zIndex: 70 }}
              />
            </div>
          </div>
        </div>
      </div>
      <div className="text-[11px] font-bold text-slate-500 mt-2">Bản dùng thử • iPhone 15 (390 × 844)</div>
    </div>
  );
}

export default function PhoneDemo() {
  return (
    <PhoneFrame>
      <App />
    </PhoneFrame>
  );
}
