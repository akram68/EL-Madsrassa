import Icon from './Icon'

export function Avatar({ initials, color = 'blue', small = false }) {
  return <span className={`avatar avatar-${color}${small ? ' avatar-small' : ''}`}>{initials}</span>
}

export function PageHeading({ eyebrow, title, description, action }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="page-description">{description}</p>}</div>{action}</div>
}

export function StatCard({ icon, label, value, note, change, color }) {
  return <article className="stat-card"><div className={`stat-icon icon-${color}`}><Icon name={icon} size={19} /></div><p className="stat-label">{label}</p><div className="stat-value-row"><strong>{value}</strong><span className="stat-change"><Icon name="arrow" size={13} /> {change}</span></div><p className="stat-note">{note}</p></article>
}

export function Modal({ open, title, description, fields, submitLabel = 'Enregistrer', onClose, onSubmit }) {
  if (!open) return null
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="modal-heading"><div><p className="eyebrow">FORMULAIRE</p><h2 id="modal-title">{title}</h2>{description && <p>{description}</p>}</div><button className="modal-close" onClick={onClose} aria-label="Fermer">×</button></div>
      <form onSubmit={onSubmit}>
        <div className="form-grid">{fields.map((field) => <label className={`form-field ${field.full ? 'form-field-full' : ''}`} key={field.name}>
          <span>{field.label}</span>
          {field.type === 'textarea' ? <textarea name={field.name} defaultValue={field.value || ''} placeholder={field.placeholder} required={field.required} /> :
            field.type === 'select' ? <select name={field.name} defaultValue={field.value || ''} required={field.required}>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select> :
            <input name={field.name} type={field.type || 'text'} defaultValue={field.value || ''} placeholder={field.placeholder} required={field.required} />}
        </label>)}</div>
        <div className="modal-actions"><button type="button" className="button button-subtle" onClick={onClose}>Annuler</button><button type="submit" className="button button-primary"><Icon name="check" size={16} /> {submitLabel}</button></div>
      </form>
    </section>
  </div>
}
