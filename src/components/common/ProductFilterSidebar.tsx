import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCategories } from '../../api/products.api';
import type { ComponentType, SVGProps } from 'react';
import type { ProductSearchParams, CategoryResponse } from '../../types/api.types';
import GridViewIcon from '../../assets/icons/material-symbols/grid_view.svg?react';
import SearchIcon from '../../assets/icons/material-symbols/search.svg?react';
import CategoryIcon from '../../assets/icons/material-symbols/category.svg?react';
import CheckroomIcon from '../../assets/icons/material-symbols/checkroom.svg?react';
import SkeletonIcon from '../../assets/icons/material-symbols/skeleton.svg?react';
import SoapIcon from '../../assets/icons/material-symbols/soap.svg?react';
import StadiaControllerIcon from '../../assets/icons/material-symbols/stadia_controller.svg?react';
import StorefrontIcon from '../../assets/icons/material-symbols/storefront.svg?react';
import { checkboxClass } from '../../lib/checkbox';

interface ProductFilterSidebarProps {
  filters: ProductSearchParams;
  onFilterChange: (filters: ProductSearchParams) => void;
  onReset: () => void;
}

// 카테고리 아이콘 매핑 (카테고리 이름 기반)
const getCategoryIcon = (categoryName: string): ComponentType<SVGProps<SVGSVGElement>> => {
  const iconMap: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    '사료 및 간식': SkeletonIcon,
    '장난감': StadiaControllerIcon,
    '위생/미용 용품': SoapIcon,
    '의류/액세서리': CheckroomIcon,
    '굿즈': StorefrontIcon,
  };
  return iconMap[categoryName] || CategoryIcon;
};

function CategoryIconFor({ name }: { name: string }) {
  const Icon = getCategoryIcon(name);
  return <Icon aria-hidden="true" className="icon" />;
}

export default function ProductFilterSidebar({
  filters,
  onFilterChange,
  onReset,
}: ProductFilterSidebarProps) {
  // 카테고리 목록 조회
  const { data: allCategories = [], isLoading: isLoadingCategories } = useQuery<CategoryResponse[]>({
    queryKey: ['categories'],
    queryFn: getCategories,
  });

  // 최상위 카테고리만 필터링 (parentId가 null인 것만)
  // 최대 10개까지만 표시 (너무 많으면 사이드바가 길어짐)
  const topLevelCategories = allCategories
    .filter(category => category.parentId === null)
    .slice(0, 10);

  // 로컬 상태 (입력 중인 값 저장 - 엔터/버튼 클릭 전까지 검색 안 함)
  const [localKeyword, setLocalKeyword] = useState(filters.keyword || '');
  const [localMinPrice, setLocalMinPrice] = useState<string>(filters.minPrice?.toString() || '');
  const [localMaxPrice, setLocalMaxPrice] = useState<string>(filters.maxPrice?.toString() || '');

  // 외부 filters가 변경되면 로컬 상태도 업데이트 (초기화 등)
  useEffect(() => {
    setLocalKeyword(filters.keyword || '');
    setLocalMinPrice(filters.minPrice?.toString() || '');
    setLocalMaxPrice(filters.maxPrice?.toString() || '');
  }, [filters.keyword, filters.minPrice, filters.maxPrice]);

  // 카테고리 선택 (즉시 검색)
  const handleCategoryClick = (categoryId: number | undefined) => {
    onFilterChange({
      ...filters,
      categoryId,
      page: 0,
    });
  };

  // 엔터키로 검색
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  // 재고 필터 (즉시 검색)
  const handleStockFilter = (inStockOnly: boolean) => {
    onFilterChange({
      ...filters,
      inStockOnly: inStockOnly || undefined,
      page: 0,
    });
  };

  // 검색 버튼 클릭 (키워드 + 가격 모두 반영)
  const handleSearch = () => {
    onFilterChange({
      ...filters,
      keyword: localKeyword || undefined,
      minPrice: localMinPrice ? Number(localMinPrice) : undefined,
      maxPrice: localMaxPrice ? Number(localMaxPrice) : undefined,
      page: 0,
    });
  };

  return (
    <aside className="w-full lg:w-64 shrink-0">
      <div className="flex flex-col gap-6 p-4 bg-card-light dark:bg-card-dark rounded-xl shadow-sm">
        {/* 검색 */}
        <div className="relative">
          <SearchIcon aria-hidden="true" className="icon absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={localKeyword}
            onChange={(e) => setLocalKeyword(e.target.value)}
            onKeyPress={handleKeyPress}
            aria-label="상품 검색"
            placeholder="상품 검색..."
            className="form-input w-full min-w-0 flex-1 resize-none overflow-hidden rounded-full text-text-light dark:text-text-dark focus:outline-0 focus:ring-2 focus:ring-brand-focus border-none bg-background-light dark:bg-gray-800 h-10 placeholder:text-gray-500 pl-10 pr-4 text-sm font-normal"
          />
        </div>

        {/* 검색 버튼 */}
        <button
          onClick={handleSearch}
          className="w-full h-10 bg-brand text-brand-contrast rounded-lg font-medium hover:bg-brand-hover transition-colors"
        >
          검색
        </button>

        {/* 카테고리 */}
        <div>
          <h3 className="text-base font-bold text-text-accent-light dark:text-text-accent-dark px-3 mb-2">
            카테고리
          </h3>
          <div className="flex flex-col gap-1">
            {/* 전체 카테고리 */}
            <button
              onClick={() => handleCategoryClick(undefined)}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-left ${
                !filters.categoryId
                  ? 'bg-brand-selected text-brand-accent'
                  : 'hover:bg-secondary-light dark:hover:bg-gray-700'
              }`}
            >
              <GridViewIcon aria-hidden="true" className="icon" />
              <p className={`text-sm ${!filters.categoryId ? 'font-bold' : 'font-medium'}`}>
                전체
              </p>
            </button>
            
            {isLoadingCategories ? (
              <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">카테고리 불러오는 중...</div>
            ) : topLevelCategories.length === 0 ? (
              <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">등록된 카테고리가 없습니다</div>
            ) : (
              <>
                {topLevelCategories.map((category) => (
                  <button
                    key={category.id}
                    onClick={() => handleCategoryClick(category.id)}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-left ${
                      filters.categoryId === category.id
                        ? 'bg-brand-selected text-brand-accent'
                        : 'hover:bg-secondary-light dark:hover:bg-gray-700'
                    }`}
                  >
                    <CategoryIconFor name={category.name} />
                    <p className={`text-sm ${filters.categoryId === category.id ? 'font-bold' : 'font-medium'}`}>
                      {category.name}
                    </p>
                  </button>
                ))}
                {topLevelCategories.length >= 10 && allCategories.filter(c => c.parentId === null).length > 10 && (
                  <div className="px-3 py-2 text-xs text-gray-400 italic">
                    (최상위 카테고리 {allCategories.filter(c => c.parentId === null).length}개 중 10개 표시)
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* 재고 필터 */}
        <div>
          <h3 className="text-base font-bold text-text-accent-light dark:text-text-accent-dark px-3 mb-2">
            재고
          </h3>
          <label className="flex items-center gap-2 px-3 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.inStockOnly || false}
              onChange={(e) => handleStockFilter(e.target.checked)}
              className={`${checkboxClass} h-4 w-4 text-brand-ink dark:text-brand`}
            />
            <span className="text-sm">재고 있는 상품만</span>
          </label>
        </div>

        {/* 가격 필터 */}
        <div>
          <h3 className="text-base font-bold text-text-accent-light dark:text-text-accent-dark px-3 mb-2">
            가격대
          </h3>
          <div className="flex gap-2 px-3">
            <input
              type="number"
              aria-label="최소 가격"
              placeholder="최소"
              value={localMinPrice}
              onChange={(e) => setLocalMinPrice(e.target.value)}
              onKeyPress={handleKeyPress}
              className="w-full h-10 px-3 rounded-lg border border-gray-200 dark:border-gray-600 bg-background-light dark:bg-gray-800 text-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="self-center text-gray-400">~</span>
            <input
              type="number"
              aria-label="최대 가격"
              placeholder="최대"
              value={localMaxPrice}
              onChange={(e) => setLocalMaxPrice(e.target.value)}
              onKeyPress={handleKeyPress}
              className="w-full h-10 px-3 rounded-lg border border-gray-200 dark:border-gray-600 bg-background-light dark:bg-gray-800 text-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
          </div>
          <p className="text-xs text-gray-400 px-3 mt-1">엔터 또는 검색 버튼으로 적용</p>
        </div>

        {/* 필터 초기화 */}
        <button
          onClick={onReset}
          className="w-full h-10 border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 rounded-lg font-medium hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
        >
          필터 초기화
        </button>
      </div>
    </aside>
  );
}

