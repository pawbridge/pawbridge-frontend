import { buttonClass } from '../../lib/button';

// 관리자 버튼도 공통 Button 모양을 쓴다. 상수 이름은 그대로 두어 버튼마다 고치지 않는다.
export const adminControl = buttonClass({ variant: 'secondary' });
export const adminPrimary = buttonClass();
// 삭제처럼 되돌릴 수 없는 행동에만 쓴다.
export const adminDanger = buttonClass({ variant: 'danger' });
