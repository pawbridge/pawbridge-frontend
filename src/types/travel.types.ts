export interface TravelRegion {
  code: string;
  name: string;
  // Places the region's public list shows. Older APIs omit it.
  placeCount?: number;
}

export interface TravelRegions {
  items: TravelRegion[];
  fetchedAt: string | null;
  availability: 'PREPARING' | 'FAILED' | 'READY';
}

export interface TravelPlace {
  contentId: string;
  title: string;
  address: string | null;
  // API contract: provider-hosted Type1/Type3 photo, otherwise null. Do not crop.
  imageUrl: string | null;
  // 반려동물 동반 구역과 견종 조건. 모르면 null, 칸이 없는 예전 API는 undefined다.
  companionArea?: 'ALL' | 'PARTIAL' | null;
  breedRule?: 'ALL_BREEDS' | 'CONDITIONAL' | null;
}

export interface TravelPlaces {
  areaCode: string;
  items: TravelPlace[];
  previewOnly: boolean;
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  fetchedAt: string | null;
  availability: 'PREPARING' | 'FAILED' | 'READY' | 'STALE' | 'PARTIAL';
}

export interface TravelConditions {
  areas: string | null;
  allowedAnimals: string | null;
  requirements: string | null;
  otherInformation: string | null;
  risks: string | null;
  facilities: string | null;
  providedItems: string | null;
}

// Provider "detailIntro" fields. Which ones are filled depends on the place type; additionalItems carries
// provider-named extras such as 입장료 or 화장실.
export interface TravelVisitInformation {
  contentTypeId: string | null;
  informationCenter: string | null;
  openPeriod: string | null;
  usageHours: string | null;
  restDate: string | null;
  parking: string | null;
  parkingFee: string | null;
  usageFee: string | null;
  reservation: string | null;
  ageRange: string | null;
  experienceGuide: string | null;
  usageSeason: string | null;
  scale: string | null;
  estimatedDuration: string | null;
  discountInformation: string | null;
  additionalItems: { name: string | null; text: string | null }[];
  status: string | null;
  fetchedAt: string | null;
}

// API contract: provider-hosted photo URLs with their public-licence type. Do not crop.
export interface TravelImageItem {
  originalUrl: string | null;
  thumbnailUrl: string | null;
  name: string | null;
  copyrightType: string | null;
}

export interface TravelDetail {
  place: TravelPlace;
  overview: string | null;
  conditions: TravelConditions;
  petInformationAvailable: boolean;
  petInformationStatus: 'PREPARING' | 'FAILED' | 'READY' | 'STALE';
  source: string;
  fetchedAt: string;
  petInformationFetchedAt: string | null;
  // Older APIs omit the fields below.
  visitInformation?: TravelVisitInformation | null;
  images?: TravelImageItem[];
  imagesStatus?: string | null;
  imagesFetchedAt?: string | null;
}
