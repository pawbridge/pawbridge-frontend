import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import AuthorContact from '../components/contact/AuthorContact';
import BlockedAuthorContent from '../components/contact/BlockedAuthorContent';
import { useBlockedAuthors } from '../components/contact/useBlockedAuthors';
import placeholderImg from '../assets/image-placeholder.svg';
import {
  getPost,
  getCommentsByPostId,
  createComment,
  deleteComment,
  deletePost
} from '../api/community.api';
import { useAuthStore } from '../store/authStore';

import { getApiErrorMessage } from '../lib/apiError';
import ArrowBackIcon from '../assets/icons/material-symbols/arrow_back.svg?react';
import { isMissingResponse, useNotFoundNoindex } from '../components/seo/useNotFoundNoindex';
import { usePageText } from '../components/seo/usePageText';
import { postPageText } from '../lib/seoDetail';
import Button from '../components/common/Button';
import LoadError from '../components/common/LoadError';
import { buttonClass } from '../lib/button';

const boardLabel: Record<string, string> = {
  MISSING: '실종',
  PROTECTION: '보호',
  REPORT: '제보',
  ADOPTION: '입양후기',
  COMMUNICATION: '소통 게시판',
};

export default function CommunityDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const postId = id ? parseInt(id, 10) : 0;
  const user = useAuthStore((state) => state.user);

  const [newComment, setNewComment] = useState('');

  // 게시글 조회
  const { data: post, isLoading: postLoading, error: postError, isFetching: postFetching, refetch: refetchPost } = useQuery({
    queryKey: ['post', postId],
    queryFn: () => getPost(postId),
    enabled: !!postId,
  });
  useNotFoundNoindex(!postId || isMissingResponse(postError));
  usePageText(post ? postPageText(post, 'community') : null);
  const blocks = useBlockedAuthors(post ? [post.authorId] : []);

  // 댓글 목록 조회
  const { data: comments = [] } = useQuery({
    queryKey: ['comments', postId],
    queryFn: () => getCommentsByPostId(postId),
    enabled: !!postId,
  });

  // 댓글 작성 mutation
  const createCommentMutation = useMutation({
    mutationFn: (content: string) => createComment(postId, { content }),
    onSuccess: () => {
      setNewComment('');
      queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      alert('댓글이 작성되었습니다.');
    },
    onError: (error) => {
      const message = getApiErrorMessage(error, '댓글 작성에 실패했습니다.');
      alert(message);
    },
  });

  // 댓글 삭제 mutation
  const deleteCommentMutation = useMutation({
    mutationFn: deleteComment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      alert('댓글이 삭제되었습니다.');
    },
    onError: (error) => {
      const message = getApiErrorMessage(error, '댓글 삭제에 실패했습니다.');
      alert(message);
    },
  });

  // 게시글 삭제 mutation
  const deletePostMutation = useMutation({
    mutationFn: deletePost,
    onSuccess: () => {
      // 게시글 목록 캐시 무효화
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      alert('게시글이 삭제되었습니다.');
      navigate('/community');
    },
    onError: (error) => {
      const message = getApiErrorMessage(error, '게시글 삭제에 실패했습니다.');
      alert(message);
    },
  });

  const handleCommentSubmit = () => {
    if (!newComment.trim()) {
      alert('댓글 내용을 입력해주세요.');
      return;
    }
    if (!user) {
      alert('로그인이 필요합니다.');
      return;
    }
    createCommentMutation.mutate(newComment);
  };

  const handleDeleteComment = (commentId: number) => {
    if (confirm('댓글을 삭제하시겠습니까?')) {
      deleteCommentMutation.mutate(commentId);
    }
  };

  const handleDeletePost = () => {
    if (confirm('게시글을 삭제하시겠습니까?')) {
      deletePostMutation.mutate(postId);
    }
  };

  if (postLoading) {
    return (
      <main className="flex-grow flex items-center justify-center">
        <p className="text-lg text-gray-600 dark:text-gray-400">게시글을 불러오는 중...</p>
      </main>
    );
  }

  if (postError && !isMissingResponse(postError)) {
    return (
      <LoadError title="게시글을 불러오지 못했어요" retrying={postFetching} onRetry={() => void refetchPost()}>
        <Link to="/community" className={buttonClass({ variant: 'secondary', size: 'medium' })}>목록으로</Link>
      </LoadError>
    );
  }

  if (postError || !post) {
    return (
      <main className="flex-grow flex items-center justify-center">
        <div className="text-center">
          <p className="text-lg text-red-600 dark:text-red-300">게시글을 찾을 수 없습니다.</p>
          <Link to="/community" className="mt-4 inline-block text-brand-accent underline-offset-4 hover:underline">
            목록으로 돌아가기
          </Link>
        </div>
      </main>
    );
  }

  const isAuthor = user?.id === post.authorId;

  return (
    <main className="flex-grow">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        {/* 뒤로 가기 */}
        <div className="mb-6">
          <Link
            to="/community"
            className="inline-flex items-center text-gray-600 dark:text-gray-400 hover:text-brand-accent dark:hover:text-brand-accent"
          >
            <ArrowBackIcon aria-hidden="true" className="icon mr-1" />
            목록으로
          </Link>
        </div>

        {/* 게시글 카드 */}
        <BlockedAuthorContent key={postId} state={blocks} authorId={post.authorId}>
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 md:p-8 mb-6">
          {/* 헤더: 모바일은 배지 줄 오른쪽에 수정, 삭제를 두고 제목이 전체 폭을 쓴다. md 이상은 버튼이 제목 오른쪽 위에 남는다.
              보이는 순서와 Tab 순서를 맞추려고 버튼을 제목보다 앞에 둔다. */}
          <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4">
            <span className="mb-3 self-center justify-self-start px-3 py-1 bg-brand-selected text-brand-accent text-sm font-semibold rounded-full">
              {boardLabel[post.boardType] || post.boardType}
            </span>
            {isAuthor && (
              <div className="mb-3 flex gap-2 md:row-span-3 md:mb-0">
                <Link
                  to={`/community/${postId}/edit`}
                  className={buttonClass({ variant: 'secondary' })}
                >
                  수정
                </Link>
                <Button
                  onClick={handleDeletePost}
                  disabled={deletePostMutation.isPending}
                  variant="danger"
                >
                  삭제
                </Button>
              </div>
            )}
            <h1 className="col-span-2 md:col-start-1 md:col-end-2 text-2xl md:text-3xl font-bold text-gray-900 dark:text-white mb-2 break-words">
              {post.title}
            </h1>
            <p className="col-span-2 md:col-start-1 md:col-end-2 text-sm text-gray-600 dark:text-gray-400">
              <AuthorContact memberId={post.authorId} nickname={post.authorName || `작성자 ${post.authorId}`} contextType="POST" contextId={postId} /> <time>{new Date(post.createdAt).toLocaleDateString('ko-KR')}</time>
            </p>
          </div>

          {/* 이미지 */}
          {post.imageUrls && post.imageUrls.length > 0 && (
            <div className="mb-6">
              <img
                src={post.imageUrls[0] || placeholderImg}
                alt={post.title}
                className="w-full max-h-96 object-contain rounded-lg mb-3"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = placeholderImg;
                }}
              />
              {post.imageUrls.length > 1 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {post.imageUrls.slice(1).map((url: string, idx: number) => (
                    <img
                      key={idx}
                      src={url || placeholderImg}
                      alt={`이미지 ${idx + 2}`}
                      className="w-full h-48 object-cover rounded-lg"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = placeholderImg;
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 본문 */}
          <div className="prose dark:prose-invert max-w-none">
            <p className="whitespace-pre-wrap text-gray-800 dark:text-gray-200">
              {post.content}
            </p>
          </div>
        </div>

        {/* 댓글 섹션 */}
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 md:p-8">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-6">
            댓글 {comments.length}
          </h2>

          {/* 댓글 작성 */}
          <div className="mb-6">
            <textarea
              aria-label="댓글"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder={user ? "댓글을 입력하세요..." : "로그인 후 댓글을 작성할 수 있습니다."}
              disabled={!user || createCommentMutation.isPending}
              className="w-full p-4 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-900 text-gray-900 dark:text-white resize-none focus:ring-2 focus:ring-brand-focus disabled:opacity-50"
              rows={3}
            />
            <div className="flex justify-end mt-2">
              <Button
                onClick={handleCommentSubmit}
                disabled={!user || createCommentMutation.isPending}
              >
                {createCommentMutation.isPending ? '작성 중...' : '댓글 작성'}
              </Button>
            </div>
          </div>

          {/* 댓글 목록 */}
          <div className="space-y-4">
            {comments.length === 0 ? (
              <p className="text-center text-gray-500 dark:text-gray-400 py-8">
                첫 댓글을 작성해보세요!
              </p>
            ) : (
              comments.map((comment) => (
                <div
                  key={comment.commentId || comment.id}
                  className="p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="font-semibold text-gray-900 dark:text-white">
                        <AuthorContact memberId={comment.authorId} nickname={comment.authorName || `작성자 ${comment.authorId}`} />
                      </span>
                      <span className="ml-2 text-sm text-gray-500 dark:text-gray-400">
                        {new Date(comment.createdAt).toLocaleDateString('ko-KR')}
                      </span>
                    </div>
                    {user?.id === comment.authorId && (
                      <button
                        onClick={() => handleDeleteComment(comment.commentId || comment.id)}
                        disabled={deleteCommentMutation.isPending}
                        className="text-sm text-red-600 dark:text-red-300 hover:underline disabled:opacity-50"
                      >
                        삭제
                      </button>
                    )}
                  </div>
                  <p className="text-gray-800 dark:text-gray-200 whitespace-pre-wrap">
                    {comment.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
        </BlockedAuthorContent>
      </div>
    </main>
  );
}
