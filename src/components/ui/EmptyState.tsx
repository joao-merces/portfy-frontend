export function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <h2 className="empty-title">{title}</h2>
      <p className="empty-text">{text}</p>
    </div>
  )
}
