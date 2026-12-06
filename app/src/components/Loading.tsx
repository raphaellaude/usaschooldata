export default function Loading({className = ''}: {className?: string}) {
  return (
    <span role="status" className={`text-sm text-gray-400 ${className}`}>
      Loading
      {[0, 1, 2].map(i => (
        <span key={i} className="animate-loading-dot" style={{animationDelay: `${i * 0.2}s`}}>
          .
        </span>
      ))}
    </span>
  );
}
