import apiClient from './client';
import { CHATBOT_REQUEST_TIMEOUT_MS } from '../lib/animalChatbotWait';
import type { Animal, PageResponse, AnimalSearchParams } from '../types/api.types';

export interface ChatbotMessageRequest {
  sessionId?: string;
  question: string;
}

export interface ChatbotMessageResponse {
  sessionId: string;
  answer: string;
  safetyNotice: string;
  provider: string;
}

export interface HealthNoteSource {
  org: string;
  title: string;
  url: string;
}

export interface HealthNote {
  id: string;
  title: string;
  summary: string[];
  cautions: string[];
  askShelter: string[];
  sources: HealthNoteSource[];
}

// text는 공고에 적힌 글자 그대로다.
export interface HealthExpression {
  text: string;
  notes: HealthNote[];
}

type AnimalDetailResponse = Animal | WrappedResponse<Animal>;

type WrappedResponse<T> = {
  code?: number;
  data: T;
  message?: string;
};

const unwrapResponse = <T>(responseData: T | WrappedResponse<T>): T => {
  if (
    responseData &&
    typeof responseData === 'object' &&
    'data' in responseData &&
    responseData.data !== undefined
  ) {
    return responseData.data as T;
  }

  return responseData as T;
};

// 동물 목록 조회 (페이지네이션, 필터링, 정렬)
export const getAnimals = async (params?: AnimalSearchParams, signal?: AbortSignal): Promise<PageResponse<Animal>> => {
  const response = await apiClient.get<PageResponse<Animal>>('/api/v1/animals', {
    signal,
    // 배열은 ageGroup[]가 아니라 ageGroup=A&ageGroup=B처럼 같은 이름을 반복해 보낸다.
    paramsSerializer: { indexes: null },
    params: {
      page: params?.page ?? 0,
      size: params?.size ?? 20,
      sort: params?.sort ?? 'createdAt,desc',
      ...(params?.species && { species: params.species }),
      ...(params?.breed && { breed: params.breed }),
      ...(params?.gender && { gender: params.gender }),
      ...(params?.neuterStatus && { neuterStatus: params.neuterStatus }),
      ...(params?.status && { status: params.status }),
      ...(params?.minAge !== undefined && { minAge: params.minAge }),
      ...(params?.maxAge !== undefined && { maxAge: params.maxAge }),
      ...(params?.ageGroup?.length && { ageGroup: params.ageGroup }),
      ...(params?.noticeEndWithinDays && { noticeEndWithinDays: params.noticeEndWithinDays }),
      ...(params?.region && { region: params.region }),
      ...(params?.city && { city: params.city }),
      ...(params?.keyword && { keyword: params.keyword }),
      ...(params?.noticeNo && { noticeNo: params.noticeNo }),
      ...(params?.shelterId && { shelterId: params.shelterId }),
      ...(params?.intakeFrom && { intakeFrom: params.intakeFrom }),
      ...(params?.intakeTo && { intakeTo: params.intakeTo }),
    },
  });
  return response.data;
};

// 동물 상세 조회
export const getAnimalById = async (id: number): Promise<Animal> => {
  const response = await apiClient.get<AnimalDetailResponse>(`/api/v1/animals/${id}`);
  
  // 응답 구조 확인: { code, data, message } 형식이거나 직접 Animal 형식일 수 있음
  const responseData = response.data;
  
  // { code, data, message } 형식인 경우
  if (responseData && typeof responseData === 'object' && 'code' in responseData && 'data' in responseData) {
    return responseData.data;
  }
  
  // 직접 Animal 객체인 경우
  if (responseData && typeof responseData === 'object' && 'id' in responseData) {
    return responseData;
  }
  
  // 예상치 못한 형식
  console.error('예상치 못한 응답 형식:', responseData);
  throw new Error('예상치 못한 API 응답 형식입니다.');
};

// 동물 찜하기
export const addFavorite = async (animalId: number): Promise<{ favoriteId: number }> => {
  const response = await apiClient.post<{ code: number; data: { favoriteId: number }; message: string }>(
    `/api/v1/favorites/${animalId}`
  );
  return response.data.data;
};

// 동물 찜 제거
export const removeFavorite = async (animalId: number): Promise<void> => {
  await apiClient.delete<{ code: number; data: null; message: string }>(`/api/v1/favorites/${animalId}`);
};

// 찜 여부 확인
export const checkFavorite = async (animalId: number, signal?: AbortSignal): Promise<boolean> => {
  const response = await apiClient.get<{ code: number; data: boolean; message: string }>(
    `/api/v1/favorites/${animalId}/check`, { signal }
  );
  return response.data.data;
};

// 동물 등록 요청 타입
// 명세서 기준: careRegNo를 사용 (shelterId 아님)
export interface CreateAnimalRequest {
  careRegNo: string; // 필수: 보호소 등록번호 (/api/v1/users/me에서 획득)
  species: 'DOG' | 'CAT' | 'ETC';
  status: 'PROTECT' | 'ADOPTION_PENDING' | 'ADOPTED' | 'EUTHANIZED' | 'NATURAL_DEATH' | 'RETURNED' | 'DONATED' | 'RELEASED' | 'ESCAPED' | 'UNKNOWN';
  noticeStartDate: string; // 필수: 공고 시작일 (YYYY-MM-DD)
  noticeEndDate: string; // 필수: 공고 종료일 (YYYY-MM-DD)
  gender: 'MALE' | 'FEMALE' | 'UNKNOWN'; // 필수: 성별
  neuterStatus: 'YES' | 'NO' | 'UNKNOWN'; // 필수: 중성화 여부 (명세서: YES, NO, UNKNOWN)
  apmsNoticeNo?: string; // 선택: 공고번호 (미입력 시 자동 생성)
  apiSource?: 'APMS_ANIMAL' | 'MANUAL'; // 선택: 데이터 출처 (미입력 시 MANUAL)
  breed?: string;
  birthYear?: number;
  weight?: string;
  color?: string;
  specialMark?: string;
  happenDate?: string; // 발견 일자
  happenPlace?: string; // 발견 장소
  imageUrl?: string;
  imageUrl2?: string;
  description?: string;
}

// 동물 등록
export const createAnimal = async (animalData: CreateAnimalRequest): Promise<Animal> => {
  const response = await apiClient.post<Animal>('/api/v1/animals', animalData);
  return response.data;
};

export type AnimalStatusValue = CreateAnimalRequest['status'];

// 동물 수정 요청 타입: 보호소가 직접 등록한 동물의 정보 항목을 통째로 바꾼다.
// 선택 항목을 null로 보내면 지운다. 보호소·공고번호·출처는 바꿀 수 없고 상태는 updateAnimalStatus로 바꾼다.
export interface UpdateAnimalRequest {
  species: CreateAnimalRequest['species'];
  noticeStartDate: string;
  noticeEndDate: string;
  gender: CreateAnimalRequest['gender'];
  neuterStatus: CreateAnimalRequest['neuterStatus'];
  breed: string | null;
  birthYear: number | null;
  weight: string | null;
  color: string | null;
  specialMark: string | null;
  happenDate: string | null;
  happenPlace: string | null;
  imageUrl: string | null;
  imageUrl2: string | null;
  description: string | null;
}

// 동물 정보 수정
export const updateAnimal = async (id: number, animalData: UpdateAnimalRequest): Promise<Animal> => {
  const response = await apiClient.put<Animal>(`/api/v1/animals/${id}`, animalData);
  return response.data;
};

// 동물 상태 변경 (입양 완료 등)
export const updateAnimalStatus = async (id: number, newStatus: AnimalStatusValue): Promise<Animal> => {
  const response = await apiClient.patch<Animal>(`/api/v1/animals/${id}/status`, { newStatus });
  return response.data;
};

// 이미지 업로드 응답 타입
export interface AnimalImageUploadResponse {
  imageUrl: string;
}

// 다중 이미지 업로드 응답 타입
export interface AnimalImagesUploadResponse {
  imageUrls: string[];
  count: number;
}

// 단일 이미지 업로드
export const uploadAnimalImage = async (file: File): Promise<AnimalImageUploadResponse> => {
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await apiClient.post<{
    code?: number;
    data?: AnimalImageUploadResponse;
    message?: string;
    imageUrl?: string; // 직접 응답인 경우
  }>(
    '/api/v1/animals/images',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  
  
  // 응답 구조 확인: 래핑되어 있으면 data.imageUrl, 아니면 직접 imageUrl
  if (response.data.data && response.data.data.imageUrl) {
    return response.data.data;
  } else if (response.data.imageUrl) {
    return { imageUrl: response.data.imageUrl };
  } else {
    console.error('이미지 업로드 응답 구조:', response.data);
    throw new Error('이미지 업로드 응답 형식이 올바르지 않습니다. 응답: ' + JSON.stringify(response.data));
  }
};

// 다중 이미지 업로드
export const uploadAnimalImages = async (files: File[]): Promise<AnimalImagesUploadResponse> => {
  const formData = new FormData();
  files.forEach((file) => {
    formData.append('files', file);
  });
  
  const response = await apiClient.post<AnimalImagesUploadResponse>(
    '/api/v1/animals/images/multiple',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  return response.data;
};

// 유사 동물 목록 조회
export const getSimilarAnimals = async (id: number): Promise<Animal[]> => {
  const response = await apiClient.get<Animal[] | { code: number; data: Animal[]; message: string }>(
    `/api/v1/animals/${id}/similar`
  );
  const data = response.data;

  if (Array.isArray(data)) {
    return data;
  }
  if (data && typeof data === 'object' && 'data' in data && Array.isArray(data.data)) {
    return data.data;
  }
  return [];
};

// 공고 특이사항에 적힌 건강 표현과 그 풀이. 풀이가 없으면 빈 배열이다.
export const getAnimalHealthNotes = async (id: number): Promise<HealthExpression[]> => {
  const response = await apiClient.get<HealthExpression[] | WrappedResponse<HealthExpression[]>>(
    `/api/v1/animals/${id}/health-notes`
  );
  const expressions = unwrapResponse(response.data);
  return Array.isArray(expressions) ? expressions : [];
};

// 챗봇 메시지 전송
export const sendAnimalChatbotMessage = async (
  animalId: number,
  request: ChatbotMessageRequest
): Promise<ChatbotMessageResponse> => {
  const response = await apiClient.post<ChatbotMessageResponse | WrappedResponse<ChatbotMessageResponse>>(
    `/api/v1/animals/${animalId}/chat/messages`,
    request,
    {
      withCredentials: true,
      timeout: CHATBOT_REQUEST_TIMEOUT_MS,
    }
  );

  return unwrapResponse(response.data);
};

// 메인 화면처럼 특정 공고 없이 묻는 포우 AI. 공고 있는 질문과 같은 요청·응답이고 시간 제한도 같다.
export const sendGeneralChatbotMessage = async (
  request: ChatbotMessageRequest
): Promise<ChatbotMessageResponse> => {
  const response = await apiClient.post<ChatbotMessageResponse | WrappedResponse<ChatbotMessageResponse>>(
    '/api/v1/chat/messages',
    request,
    {
      withCredentials: true,
      timeout: CHATBOT_REQUEST_TIMEOUT_MS,
    }
  );

  return unwrapResponse(response.data);
};
