// ========== 동물(Animal) 관련 타입 ==========

// 동물 정보
export interface Animal {
  id: number;
  name: string;
  species: string;              // 종 (강아지, 고양이 등)
  breed?: string;               // 품종
  gender: 'MALE' | 'FEMALE' | 'UNKNOWN';  // 성별
  age?: number;                 // 나이 (현재 연도 - 출생 연도)
  weight?: string;              // API 체중 원문 (예: "3(Kg)", "3.5")
  description?: string;         // 설명
  imageUrl?: string;            // 이미지 URL
  imageUrl2?: string;           // 추가 이미지 URL
  status: 'AVAILABLE' | 'ADOPTED' | 'RESERVED' | 'UNAVAILABLE' | 'PROTECT' | 'ADOPTION_PENDING' | 'EUTHANIZED' | 'NATURAL_DEATH' | 'RETURNED' | 'DONATED' | 'RELEASED' | 'ESCAPED' | 'UNKNOWN';  // 상태
  shelterId: number;            // 보호소 ID
  shelterName?: string;         // 보호소 이름
  shelter?: { name?: string; phone?: string }; // 기존 응답의 보호소 요약 정보
  careRegNo?: string;           // 보호소 등록번호
  favoriteCount?: number;        // 찜 횟수
  createdAt?: string;            // 등록일
  updatedAt?: string;            // 수정일
  // 추가 필드들
  noticeNo?: string;            // 공고번호
  apmsNoticeNo?: string;        // APMS 공고번호
  noticeStartDate?: string;   // 공고 시작일
  noticeEndDate?: string;       // 공고 종료일
  color?: string;               // 색상
  neutered?: boolean;           // 중성화 여부
  neuterStatus?: string;        // 중성화 상태
  region?: string;              // 지역
  city?: string;                // 시/군/구
  foundPlace?: string;          // 발견 장소
  happenPlace?: string;         // 발생 장소
  happenDate?: string;         // 발생 일자
  birthYear?: number;           // 출생년도
  specialMark?: string;         // 특이사항
  apiSource?: 'APMS_ANIMAL' | 'MANUAL'; // 데이터 출처 (APMS 배치 또는 수동 등록)
}

// 동물 검색 파라미터
// 출생연도로 계산한 대략 나이 구간
export type AnimalAgeGroup = 'UNDER_ONE' | 'ONE_TO_SIX' | 'SEVEN_PLUS';

export interface AnimalSearchParams {
  intakeFrom?: string;
  intakeTo?: string;
  keyword?: string;              // 검색어 (이름, 품종, 설명)
  noticeNo?: string;             // 공고번호 (완전 일치)
  species?: string;             // 종 필터
  gender?: 'MALE' | 'FEMALE' | 'UNKNOWN';
  status?: 'AVAILABLE' | 'ADOPTED' | 'RESERVED' | 'UNAVAILABLE' | 'PROTECT';
  shelterId?: number;           // 보호소 ID
  careRegNo?: string;            // 보호소 등록번호
  minAge?: number;               // 최소 나이 (예전 주소 호환)
  maxAge?: number;               // 최대 나이 (예전 주소 호환)
  ageGroup?: AnimalAgeGroup[];   // 나이 구간 (반복 파라미터)
  noticeEndWithinDays?: number;  // 공고가 이 일수 안에 끝나는 동물만 (1~30)
  page?: number;                 // 페이지 번호 (기본 0)
  size?: number;                 // 페이지 크기 (기본 20)
  sortBy?: 'createdAt' | 'name' | 'age';  // 정렬 기준
  sortOrder?: 'asc' | 'desc';    // 정렬 순서
  // 추가 필터
  sort?: string;                 // 정렬 (임시)
  breed?: string;                // 품종
  neuterStatus?: string;        // 중성화 상태
  region?: string;               // 지역
  city?: string;                 // 시/군/구
}

// 동물 검색 응답
export interface AnimalSearchResponse {
  items: Animal[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  hasNext: boolean;
}

// ========== 상품(Product) 관련 타입 ==========

// 상품 상태
export type ProductStatus = 'ACTIVE' | 'HIDDEN' | 'SOLD_OUT' | 'DELETED';

// 상품 SKU
export interface ProductSku {
  skuId: number;
  skuCode: string;
  price: number;
  stockQuantity: number;
  optionValueIds: number[];     // 옵션 값 ID 배열
  optionName?: string;          // 옵션 조합 이름 (예: "Color: Red, Size: L")
  options?: Record<string, string>; // 옵션 정보 (Map 형태, 예: { "Color": "Red", "Size": "L" })
}

// 상품 정보 (상세)
export interface Product {
  productId: number;
  name: string;
  description: string;
  imageUrl: string;
  status: ProductStatus;
  viewCount?: number;
  createdAt?: string;
  updatedAt?: string;
  categoryId?: number;
  categoryName?: string;
  skus?: ProductSku[];
}

// 상품 목록 아이템 (검색 결과)
export interface ProductListItem {
  id: number;
  skuId: number;
  name: string;
  optionName?: string;         // 예: "Color: Red, Size: L"
  price: number;
  totalStock: number;
  imageUrl?: string;
  status?: ProductStatus;
  createdAt?: string;          // 등록일
}

// 상품 검색 파라미터
export interface ProductSearchParams {
  keyword?: string;            // 검색어 (상품명, 설명, 옵션명)
  categoryId?: number;         // 카테고리 ID
  minPrice?: number;           // 최소 가격
  maxPrice?: number;           // 최대 가격
  inStockOnly?: boolean;       // 재고 있는 상품만 (기본: false)
  sortBy?: 'price' | 'createdAt' | 'skuId';  // 정렬 기준 (기본: skuId)
  sortOrder?: 'asc' | 'desc';  // 정렬 순서 (기본: desc)
  page?: number;               // 페이지 번호 (기본 0)
  size?: number;               // 페이지 크기 (기본 20)
  status?: ProductStatus;       // 상품 상태 필터
}

// 상품 검색 응답
export interface ProductSearchResponse {
  items: ProductListItem[];
  totalCount: number;
  currentPage: number;
  totalPages: number;
  hasNext: boolean;
}

// 옵션 값
export interface OptionValue {
  id: number;
  name: string;
  groupId: number;
  groupName: string;
}

// 옵션 그룹 (API 응답)
export interface OptionGroupResponse {
  id: number;
  name: string;
  values: OptionValue[];
}

// 옵션 그룹 생성 요청
export interface CreateOptionGroupRequest {
  name: string;
  values?: string[]; // 옵션 값 이름 배열 (생성 시 함께 생성)
}

// 옵션 그룹 수정 요청
export interface UpdateOptionGroupRequest {
  name: string;
}

// 옵션 값 생성 요청
export interface CreateOptionValueRequest {
  name: string;
}

// 옵션 값 수정 요청
export interface UpdateOptionValueRequest {
  name: string;
}

// 카테고리 (API 응답)
export interface CategoryResponse {
  id: number;
  name: string;
  description?: string;
  parentId: number | null;
  children: CategoryResponse[];
}

export interface CreateCategoryRequest {
  name: string;
  description?: string;
  parentId?: number | null;
}

export interface UpdateCategoryRequest {
  name: string;
  description?: string;
  parentId?: number | null;
}

// 상품 생성 요청
export interface CreateProductRequest {
  name: string;
  description: string;
  imageUrl: string;
  categoryId: number;
  skus: {
    skuCode: string;
    price: number;
    stockQuantity: number;
    optionValueIds: number[];     // 옵션 값 ID 배열
  }[];
}

// 상품 수정 요청
export interface UpdateSku {
  id: number; // SKU ID 필수
  price?: number;
  stockQuantity?: number;
  // optionValueIds는 수정 불가
}

export interface UpdateProductRequest {
  name?: string;
  description?: string;
  imageUrl?: string;
  status?: ProductStatus;
  categoryId?: number;
  skus?: UpdateSku[];
}

// 이미지 업로드 응답
export interface ImageUploadResponse {
  imageUrl: string;
}

// 페이지네이션 응답 (Spring Data JPA Page 형식)
export interface PageResponse<T> {
  content: T[];                // 데이터 목록
  pageable: {
    pageNumber: number;
    pageSize: number;
    sort: {
      sorted: boolean;
      unsorted: boolean;
      empty: boolean;
    };
    offset: number;
    paged: boolean;
    unpaged: boolean;
  };
  totalPages: number;          // 전체 페이지 수
  totalElements: number;       // 전체 결과 수
  last: boolean;               // 마지막 페이지 여부
  first: boolean;              // 첫 페이지 여부
  numberOfElements: number;    // 현재 페이지의 결과 수
  size: number;                // 페이지 크기
  number: number;              // 현재 페이지 번호
  empty: boolean;              // 결과가 비어있는지 여부
}

// ========== 장바구니(Cart) 관련 타입 ==========

// 장바구니 아이템
export interface CartItem {
  id: number;
  skuId: number;
  skuCode: string;
  productId: number;
  productName: string;
  productImageUrl: string;
  optionName?: string;         // 예: "Color: Red, Size: L"
  price: number;
  quantity: number;
  stockQuantity: number;       // 현재 재고
}

// 장바구니에 상품 추가 요청
export interface AddToCartRequest {
  skuId: number;
  quantity: number;
}

// ========== 주문(Order) 관련 타입 ==========

// 주문 상태
export type OrderStatus = 'PENDING' | 'PAID' | 'COMPLETED' | 'CANCELLED' | 'FAILED';

// 배송 상태
export type DeliveryStatus = 'READY' | 'SHIPPING' | 'DELIVERED';

// 주문 아이템
export interface OrderItem {
  productName: string;
  skuCode: string;
  price: number;
  quantity: number;
  orderItemId?: number; // 주문 생성 응답에만 포함될 수 있음
}

// 주문 목록 항목 (일반 사용자용)
export interface OrderListItem {
  orderId: number;
  orderUuid: string;
  totalAmount: number;
  status: OrderStatus;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  deliveryMessage?: string;
  createdAt: string;
  items: OrderItem[];
}

// 주문 목록 항목 (관리자용)
export interface AdminOrderListItem {
  orderId: number;
  orderUuid: string;
  userId: number;
  totalAmount: number;
  status: OrderStatus;
  deliveryStatus: DeliveryStatus;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  deliveryMessage?: string;
  createdAt: string;
  items: OrderItem[];
}

// 주문 상세 정보 (일반 사용자용)
export interface OrderDetail {
  orderId: number;
  orderUuid: string;
  totalAmount: number;
  status: OrderStatus;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  deliveryMessage?: string;
  createdAt: string;
  items: OrderItem[];
}

// 주문 상세 정보 (관리자용)
export interface AdminOrderDetail {
  orderId: number;
  orderUuid: string;
  userId: number;
  totalAmount: number;
  status: OrderStatus;
  deliveryStatus: DeliveryStatus;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  deliveryMessage?: string;
  createdAt: string;
  items: OrderItem[];
}

// 주문 목록 조회 파라미터 (일반 사용자용)
export interface OrderListParams {
  status?: OrderStatus;
  page?: number;
  size?: number;
}

// 주문 목록 조회 파라미터 (관리자용)
export interface AdminOrderListParams {
  status?: OrderStatus;
  deliveryStatus?: DeliveryStatus;
  userId?: number;
  keyword?: string;
  sortBy?: 'createdAt' | 'totalAmount' | 'status';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  size?: number;
}

// 주문 목록 응답 (일반 사용자용)
export type OrderListResponse = PageResponse<OrderListItem>;

// 주문 목록 응답 (관리자용)
export type AdminOrderListResponse = PageResponse<AdminOrderListItem>;

// 주문 상태 변경 요청
export interface UpdateOrderStatusRequest {
  status: OrderStatus;
}

// 배송 상태 변경 요청
export interface UpdateDeliveryStatusRequest {
  deliveryStatus: DeliveryStatus;
}

// 주문 생성 요청
export interface CreateOrderRequest {
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  deliveryMessage?: string;
  orderItems: OrderItem[];
}

// 주문 생성 응답
export interface CreateOrderResponse {
  orderId: number;
  orderUuid: string;
  totalAmount: number;
  status: OrderStatus;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  deliveryMessage?: string;
  createdAt: string;
  items: OrderItem[];
}

// 바로 주문 요청 (장바구니 생략)
export interface DirectOrderRequest {
  skuId: number;
  quantity: number;
  receiverName: string;
  receiverPhone: string;
  deliveryAddress: string;
  deliveryMessage?: string;
}

// ========== 커뮤니티(Community) 관련 타입 ==========

// 게시판 타입
export type BoardType = 'MISSING' | 'COMMUNICATION' | 'ADOPTION' | 'PROTECTION' | 'REPORT';

export type AnimalReportKind = 'MISSING' | 'SIGHTING';
export type ReportAnimalType = 'DOG' | 'CAT' | 'OTHER';

export interface AnimalReportInput {
  province?: string | null;
  district?: string | null;
  animalType?: ReportAnimalType | null;
  kind: AnimalReportKind;
  occurredOn: string;
  approximateTime: string | null;
  region: string;
  landmark: string | null;
  species: string;
  animalName: string | null;
  coatColor: string | null;
  animalSize: string | null;
  distinguishingFeatures: string | null;
  direction: string | null;
  description: string;
}

export interface AnimalReportResponse extends AnimalReportInput {
  reportId: number;
  authorId: number;
  authorNickname: string;
  title: string;
  imageUrls: string[];
  createdAt: string;
  updatedAt: string;
}

// 게시글 생성 요청
export interface CreatePostRequest {
  title: string;
  content: string;
  boardType: BoardType;
}

// 게시글 수정 요청
export interface UpdatePostRequest {
  title?: string;  // 제목 (1-200자, 선택적)
  content?: string;  // 내용 (1자 이상, 선택적)
}

// 게시글 응답
export interface PostResponse {
  id: number;
  postId?: number;              // id와 동일 (호환성을 위해)
  title: string;
  content: string;
  boardType: BoardType;
  authorId: number;
  authorName: string;
  authorNickname?: string;      // 관리자 페이지용
  imageUrls?: string[];
  createdAt: string;
  updatedAt?: string;
  viewCount?: number;
  likeCount?: number;
}

// 댓글 생성 요청
export interface CreateCommentRequest {
  content: string;
}

// 댓글 수정 요청
export interface UpdateCommentRequest {
  content: string;
}

// 댓글 응답
export interface CommentResponse {
  id: number;
  commentId?: number;           // id와 동일 (호환성을 위해)
  content: string;
  authorId: number;
  authorName: string;
  createdAt: string;
  updatedAt?: string;
}

// ========== 위시리스트(Wishlist) 관련 타입 ==========

// 위시리스트 아이템
export interface WishlistItem {
  wishlistId: number;
  skuId: number;
  skuCode: string;
  productId: number;
  productName: string;
  productDescription?: string;
  productImageUrl: string;
  productStatus: ProductStatus;
  price: number;
  options: Record<string, string>; // Map 형태, 예: { "Color": "Red", "Size": "L" }
  categoryId?: number;
  categoryName?: string;
  createdAt: string;
}

// 위시리스트 검색 파라미터
export interface WishlistSearchParams {
  page?: number;  // 페이지 번호 (기본 0)
  size?: number;  // 페이지 크기 (기본 20)
}

// 위시리스트 검색 응답
export type WishlistSearchResponse = PageResponse<WishlistItem>;

// ========== 관리자 통계 관련 타입 ==========

// 일별 가입자 수 통계
export interface DailySignupStatsResponse {
  date: string;  // LocalDate
  count: number;
}

// 기간별 가입자 수 통계
export interface SignupPeriodsResponse {
  today: DailySignupStatsResponse[];
  last7Days: DailySignupStatsResponse[];
  last30Days: DailySignupStatsResponse[];
  thisMonth: DailySignupStatsResponse[];
}

// 일별 동물 등록 건수 통계
export interface DailyAnimalStatsResponse {
  date: string;  // LocalDate
  count: number;
}

// ========== 게시글 관리 관련 타입 ==========

// 관리자용 게시글 목록 조회 파라미터
export interface AdminPostListParams {
  boardType?: BoardType;  // 게시판 타입 필터
  keyword?: string;  // 검색어 (제목 또는 내용)
  page?: number;  // 페이지 번호 (기본 0)
  size?: number;  // 페이지 크기 (기본 20)
  sort?: string;  // 정렬 (예: 'createdAt,desc')
}

// 관리자용 게시글 목록 응답
export type AdminPostListResponse = PageResponse<PostResponse>;

// ========== 마이페이지 관련 타입 ==========

// 찜한 동물 정보
export interface FavoriteWithAnimalDto {
  // Favorite 정보
  favoriteId: number;
  userId: number;
  animalId: number;
  createdAt: string;

  // Animal 정보
  breed: string | null;
  species: string | null;
  gender: string | null;
  age: number | null;
  imageUrl: string | null;
  shelterName: string | null;
  status: string | null;
  apmsNoticeNo?: string | null;
  specialMark?: string | null;
}

// 찜한 동물 목록 응답
export interface FavoriteListResponse {
  userId: number;
  totalCount: number;
  favorites: FavoriteWithAnimalDto[];
}

// 공개 유기동물 통계
export interface TodayAnimalStats {
  date: string;
  rescuedToday: number;
  adoptedToday: number;
}

export interface AnimalStatusStats {
  status: string;
  label: string;
  count: number;
}

export interface RegionalAnimalStats {
  region: string;
  count: number;
}
