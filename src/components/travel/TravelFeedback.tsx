import Button from '../common/Button';

export default function TravelFeedback({ title, description, error = false, onRetry }: {
  title: string; description: string; error?: boolean; onRetry?: () => void;
}) {
  return (
    <section role={error ? 'alert' : 'status'} className="rounded-xl border border-border-light bg-gray-50 px-6 py-16 text-center dark:border-border-dark dark:bg-card-dark">
      <h2 className="text-xl font-bold leading-tight tracking-[-0.015em]">{title}</h2>
      <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-400">{description}</p>
      {onRetry && (
        <Button size="medium" className="mt-6" onClick={onRetry}>다시 시도</Button>
      )}
    </section>
  );
}
