import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getPost, updatePost } from '../api/community.api';
import { useAuthStore } from '../store/authStore';
import { getApiErrorMessage } from '../lib/apiError';
import { buttonClass } from '../lib/button';
import Button from '../components/common/Button';
import LoadError from '../components/common/LoadError';
import { isMissingResponse } from '../components/seo/useNotFoundNoindex';
import AddPhotoAlternateIcon from '../assets/icons/material-symbols/add_photo_alternate.svg?react';
import CloseIcon from '../assets/icons/material-symbols/close.svg?react';

export default function AdoptionEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const postId = id ? parseInt(id, 10) : 0;
  const user = useAuthStore((state) => state.user);

  const [form, setForm] = useState({
    title: '',
    content: '',
    files: [] as File[],
  });

  // 기존 게시글 조회
  const { data: post, isLoading, error, isFetching, refetch } = useQuery({
    queryKey: ['post', postId],
    queryFn: () => getPost(postId),
    enabled: !!postId,
  });

  // 게시글 데이터로 폼 초기화
  useEffect(() => {
    if (post) {
      // 작성자 확인
      if (user?.id !== post.authorId) {
        alert('수정 권한이 없습니다.');
        navigate(`/adoption/${postId}`);
        return;
      }

      // BoardType이 ADOPTION인지 확인
      if (post.boardType !== 'ADOPTION') {
        alert('입양후기 게시글이 아닙니다.');
        navigate(`/adoption/${postId}`);
        return;
      }

      setForm({
        title: post.title,
        content: post.content,
        files: [],
      });
    }
  }, [post, user, postId, navigate]);

  // 게시글 수정 mutation
  const updatePostMutation = useMutation({
    mutationFn: (data: { title: string; content: string; files?: File[] }) =>
      updatePost(postId, { title: data.title, content: data.content }, data.files),
    onSuccess: (data) => {
      // 게시글 목록과 상세 캐시 무효화
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['post', postId] });
      alert('입양후기가 수정되었습니다.');
      navigate(`/adoption/${data.postId || data.id}`);
    },
    onError: (error) => {
      const message = getApiErrorMessage(error, '입양후기 수정에 실패했습니다.');
      alert(message);
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setForm({ ...form, files: [...form.files, ...newFiles] });
    }
  };

  const removeFile = (index: number) => {
    setForm({ ...form, files: form.files.filter((_, i) => i !== index) });
  };

  const handleSubmit = () => {
    if (!form.title.trim() || !form.content.trim()) {
      alert('제목과 내용을 모두 입력해주세요.');
      return;
    }

    updatePostMutation.mutate({
      title: form.title,
      content: form.content,
      files: form.files.length > 0 ? form.files : undefined,
    });
  };

  if (isLoading) {
    return (
      <main className="flex-grow flex items-center justify-center">
        <p className="text-lg text-gray-600 dark:text-gray-400">게시글을 불러오는 중...</p>
      </main>
    );
  }

  if (error && !isMissingResponse(error)) {
    return (
      <LoadError title="입양후기를 불러오지 못했어요" retrying={isFetching} onRetry={() => void refetch()}>
        <Link to="/adoption" className={buttonClass({ variant: 'secondary', size: 'medium' })}>목록으로</Link>
      </LoadError>
    );
  }

  if (error || !post) {
    return (
      <main className="flex-grow flex items-center justify-center">
        <div className="text-center">
          <p className="text-lg text-red-600 dark:text-red-300">입양후기를 찾을 수 없습니다.</p>
          <Link to="/adoption" className="mt-4 inline-block text-brand-accent underline-offset-4 hover:underline">
            목록으로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex flex-1 items-center justify-center py-10 px-4 sm:px-6 md:px-8">
      <div className="w-full max-w-4xl bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700">
        <div className="flex flex-col gap-8 p-6 sm:p-10">
          <div>
            <h1 className="text-brand-ink dark:text-white text-4xl font-black leading-tight tracking-[-0.033em]">
              입양후기 수정
            </h1>
          </div>

          <div className="flex flex-col gap-6">
            {/* Title Input */}
            <label className="flex flex-col w-full">
              <p className="text-brand-ink dark:text-white text-base font-medium leading-normal pb-2">
                제목 *
              </p>
              <input
                className="form-input flex w-full min-w-0 flex-1 resize-none overflow-hidden rounded-lg text-brand-ink dark:text-white focus:outline-0 focus:ring-2 focus:ring-brand-focus border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 h-14 placeholder:text-gray-400 dark:placeholder:text-gray-500 p-4 text-base font-normal leading-normal"
                placeholder="제목을 입력하세요"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>

            {/* Content Textarea */}
            <label className="flex flex-col w-full">
              <p className="text-brand-ink dark:text-white text-base font-medium leading-normal pb-2">
                내용 *
              </p>
              <textarea
                className="form-input flex w-full min-w-0 flex-1 resize-y overflow-hidden rounded-lg text-brand-ink dark:text-white focus:outline-0 focus:ring-2 focus:ring-brand-focus border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 min-h-60 placeholder:text-gray-400 dark:placeholder:text-gray-500 p-4 text-base font-normal leading-normal"
                placeholder="내용을 입력하세요"
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
              />
            </label>

            {/* 기존 이미지 표시 */}
            {post.imageUrls && post.imageUrls.length > 0 && (
              <div className="flex flex-col gap-4">
                <p className="text-brand-ink dark:text-white text-base font-medium leading-normal">
                  기존 이미지 (수정 시 새 파일을 업로드하면 기존 파일은 삭제됩니다)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {post.imageUrls.map((url: string, index: number) => (
                    <div key={index} className="relative aspect-square rounded-lg overflow-hidden">
                      <img
                        alt={`기존 이미지 ${index + 1}`}
                        className="w-full h-full object-cover"
                        src={url}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Photo Upload Grid */}
            {form.files.length > 0 && (
              <div className="flex flex-col gap-4">
                <p className="text-brand-ink dark:text-white text-base font-medium leading-normal">
                  새 이미지 ({form.files.length}개)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {form.files.map((file, index) => (
                    <div key={index} className="relative group aspect-square rounded-lg overflow-hidden">
                      <img
                        alt={`첨부 ${index + 1}번 미리보기`}
                        className="w-full h-full object-cover"
                        src={URL.createObjectURL(file)}
                      />
                      <button
                        className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                        onClick={() => removeFile(index)}
                        type="button"
                        aria-label={`사진 ${index + 1} 삭제`}
                      >
                        <CloseIcon aria-hidden="true" className="icon text-base" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* File Upload Button */}
            <div className="flex flex-col gap-4">
              <label className="flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 hover:border-brand-focus dark:hover:border-brand-focus transition-colors cursor-pointer p-4">
                <AddPhotoAlternateIcon aria-hidden="true" className="icon text-brand-accent text-2xl" />
                <span className="text-gray-700 dark:text-gray-300 font-medium">
                  이미지 추가
                </span>
                <input
                  className="sr-only"
                  multiple
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                />
              </label>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col-reverse sm:flex-row justify-end items-center gap-4 pt-6 border-t border-gray-200 dark:border-gray-700">
              <Link
                to={`/adoption/${postId}`}
                className={buttonClass({ variant: 'secondary', size: 'medium', className: 'w-full sm:w-auto min-w-[84px]' })}
              >
                취소
              </Link>
              <Button
                size="medium"
                onClick={handleSubmit}
                disabled={updatePostMutation.isPending}
                className="w-full sm:w-auto min-w-[84px]"
              >
                {updatePostMutation.isPending ? '수정 중...' : '수정완료'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
