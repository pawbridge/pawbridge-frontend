// 목록 조건에 쓰는 체크박스의 공통 모양. 고른 색은 text-* 클래스로 따로 준다(@tailwindcss/forms가 글자색으로 칠한다).
// 기본 rounded(8px)는 16px 상자를 원으로 만들어 하나만 고르는 칸처럼 보이므로 4px로 둔다.
// 폼 기본 바탕은 다크에서도 흰색이라, 고르지 않은 상자가 고른 것처럼 보이지 않게 어두운 바탕을 준다.
export const checkboxClass = 'rounded-[4px] border-gray-300 focus:ring-brand-focus dark:border-gray-500 dark:bg-card-dark dark:checked:border-brand dark:checked:bg-brand';

// 하나만 고르는 라디오. 바탕과 테두리는 체크박스와 같은 이유로 다크 값을 따로 준다.
export const radioClass = 'border-gray-500 text-brand focus:ring-brand-focus dark:bg-card-dark dark:checked:border-brand dark:checked:bg-brand';
