// 이용 기록에 무엇을 남길지 정하는 규칙. 브라우저 기능(누름 신호, 전송)은 components/visits/UsageTracker.tsx가 맡는다.
// 버튼에 보이는 글자와 입력 중인 글자는 보내지 않는다. 글 제목이나 닉네임이 섞일 수 있다.
// 서버(UsageRecordPolicy)가 같은 규칙을 다시 확인하므로, 여기서 정하지 않은 값은 보내도 저장되지 않는다.

export type UsageAction = 'PAGE_VIEW' | 'PAGE_LEAVE' | 'CLICK' | 'SEARCH';
export interface UsageTarget { targetType: string; targetId: string }
export interface UsageItem extends Partial<UsageTarget> {
  action: UsageAction;
  page: string;
  pageId: string;
  agoMillis: number;
  name?: string;
  searchText?: string;
  detail?: Record<string, unknown>;
}
export interface Pressed { logName?: string | null; href?: string | null }
type PressedItem = Pick<UsageItem, 'name' | 'targetType' | 'targetId' | 'detail'>;

// 서버가 한 번에 받는 수와 같다. 5초마다 보내므로 사람이 쓰는 동안에는 닿지 않는다.
const MAX_WAITING_ITEMS = 50;
// 켜 둔 채 자리를 비운 시간은 알 수 없어서, 한 화면에 이만큼까지만 센다.
const MAX_PAGE_SECONDS = 30 * 60;

const targetTypes: Record<string, string> = {
  animals: 'animal', shelters: 'shelter', travel: 'place', community: 'post', adoption: 'post', reports: 'report', products: 'product',
};

/** 우리가 정한 화면 이름(영문 소문자)만 남긴다. 번호, 채팅방 UUID, 없는 주소에 적힌 글자는 모두 :id가 된다. */
export function pageKind(pathname: string): string {
  return '/' + pathname.split('/').filter(Boolean).map(part => /^[a-z-]+$/.test(part) ? part : ':id').join('/');
}

// 누구나 볼 수 있는 상세 화면만 번호를 남긴다. 쪽지, 채팅, 주문은 여기에 없어서 번호가 만들어지지 않는다.
export function pageTarget(pathname: string): UsageTarget | null {
  const [, area, id] = /^\/([a-z]+)\/(\d+)\/?$/.exec(pathname) ?? [];
  return area && targetTypes[area] ? { targetType: targetTypes[area], targetId: id } : null;
}

export function describePress({ logName, href }: Pressed, location: string): PressedItem {
  const here = new URL(location);
  const current = pageTarget(here.pathname) ?? {};
  const named = logName ? { name: logName } : {};
  if (!href) return logName ? { ...named, ...current } : {};

  const url = new URL(href, here);
  if (url.protocol === 'tel:') return { name: 'call', ...named, ...current };
  if (url.protocol === 'mailto:') return { name: 'mail', ...named };
  if (url.origin !== here.origin) return { name: 'external_link', ...named };
  return { ...named, ...pageTarget(url.pathname), detail: { to: pageKind(url.pathname) } };
}

/** 조건 없이 목록을 열거나 쪽만 넘긴 것은 검색이 아니다. */
export const hasConditions = (params: URLSearchParams): boolean => [...params.keys()].some(key => key !== 'page' && key !== 'size');

interface OpenPage {
  pathname: string;
  pageId: string;
  shownAt: number | null;
  countedSeconds: number;
  moved: boolean;
}

/** 화면 하나를 열고 떠날 때까지를 묶는다. 화면 이름은 들어올 때 정한 것을 끝까지 쓴다. */
export class UsageSession {
  private readonly now: () => number;
  private readonly newId: () => string;
  private page: OpenPage | null = null;
  private lastSearch = '';
  private waiting: (Omit<UsageItem, 'agoMillis'> & { at: number })[] = [];

  constructor(now: () => number, newId: () => string) {
    this.now = now;
    this.newId = newId;
  }

  /** 새 탭으로 뒤에 열어 둔 화면은 아직 보고 있지 않다. 보이면 show()부터 센다. */
  open(pathname: string, visible = true): void {
    const previous = this.page;
    if (previous?.pathname === pathname) return;
    this.hide();
    this.page = { pathname, pageId: this.newId(), shownAt: visible ? this.now() : null, countedSeconds: 0, moved: false };
    this.add('PAGE_VIEW', { ...pageTarget(pathname), ...(previous && { detail: { from: pageKind(previous.pathname) } }) });
  }

  /** 꺼지거나 관리자 화면으로 갔다. 아직 보내지 않은 것도 버린다. */
  stop(): void {
    this.page = null;
    this.lastSearch = '';
    this.waiting = [];
  }

  press(pressed: Pressed, location: string): void {
    this.add('CLICK', describePress(pressed, location));
  }

  /** 목록은 다시 그려질 때마다, 상세를 보고 돌아올 때마다 부른다. 바로 앞과 같은 검색이면 결과 수가 달라도 다시 남기지 않는다. */
  search(searchText: string | undefined, conditions: Record<string, unknown>, repeatable = false): void {
    if (!this.page) return;
    const detail = Object.fromEntries(Object.entries(conditions).filter(([, value]) => value !== undefined && value !== ''));
    const signature = JSON.stringify([searchText, { ...detail, resultCount: undefined }]);
    if (!repeatable && this.lastSearch === signature) return;
    this.lastSearch = signature;
    this.add('SEARCH', { searchText, detail });
  }

  moved(): void {
    if (this.page) this.page.moved = true;
  }

  /** 화면이 가려졌거나 떠난다. 다시 보이면 이어서 세고, 한 화면의 머문 시간은 같은 pageId의 seconds를 더한 값이다. */
  hide(): void {
    const page = this.page;
    if (!page || page.shownAt === null) return;
    const passed = Math.max(0, Math.round((this.now() - page.shownAt) / 1000));
    const seconds = Math.min(passed, MAX_PAGE_SECONDS - page.countedSeconds);
    page.shownAt = null;
    page.countedSeconds += seconds;
    this.add('PAGE_LEAVE', { detail: { seconds, moved: page.moved } });
  }

  show(): void {
    if (this.page && this.page.shownAt === null) this.page.shownAt = this.now();
  }

  /** 쌓인 줄을 꺼낸다. 기기 시계가 틀려도 되도록 시각 대신 얼마나 지났는지를 보낸다. */
  take(): UsageItem[] {
    const now = this.now();
    const items = this.waiting.map(({ at, action, page, pageId, ...rest }) =>
      ({ action, page, pageId, agoMillis: Math.max(0, Math.round(now - at)), ...rest }));
    this.waiting = [];
    return items;
  }

  private add(action: UsageAction, item: Omit<UsageItem, 'action' | 'page' | 'pageId' | 'agoMillis'>): void {
    if (!this.page || this.waiting.length >= MAX_WAITING_ITEMS) return;
    this.waiting.push({ action, page: pageKind(this.page.pathname), pageId: this.page.pageId, at: this.now(), ...item });
  }
}
