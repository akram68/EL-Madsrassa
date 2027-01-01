import { useState } from 'react'
import Icon from '../components/Icon'
import { PageHeading } from '../components/Common'
import { timetable } from '../data/mockData'

const weekdays = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.']
const hours = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00']
const formatTime = (time) => `${String(Math.floor(time)).padStart(2, '0')}:${time % 1 ? '30' : '00'}`

export default function TimetablePage({ openModal, notify }) {
  const [weekOffset, setWeekOffset] = useState(0)
  const [generation, setGeneration] = useState(null)
  const generate = () => {
    setGeneration('generation')
    window.setTimeout(() => { setGeneration(null); notify('Emploi du temps généré : 96 contraintes respectées') }, 650)
  }
  return <>
    <PageHeading eyebrow="ORGANISATION" title="Emploi du temps" description="Planifiez les cours manuellement ou générez une semaine optimisée." action={<div className="heading-actions"><button className="button button-subtle" onClick={generate}><Icon name={generation ? 'refresh' : 'activity'} size={16} /> {generation ? 'Génération…' : 'Générer'}</button><button className="button button-primary" onClick={() => openModal('course')}><Icon name="plus" size={17} /> Ajouter un cours</button></div>} />
    <section className="panel timetable-panel">
      <div className="timetable-toolbar"><div className="week-controls"><button className="icon-button week-arrow" onClick={() => setWeekOffset(weekOffset - 1)}><Icon name="left" /></button><button className="icon-button week-arrow" onClick={() => setWeekOffset(weekOffset + 1)}><Icon name="right" /></button><strong>{weekOffset === 0 ? '16 – 20 novembre 2026' : `${16 + weekOffset * 7} – ${20 + weekOffset * 7} novembre 2026`}</strong>{weekOffset !== 0 && <button className="today-button" onClick={() => setWeekOffset(0)}>Cette semaine</button>}</div><button className="button button-subtle"><Icon name="filter" size={16} /> Tous les niveaux</button></div>
      <div className="calendar-scroll"><div className="calendar-grid">
        <div className="calendar-corner">HEURE</div>
        {weekdays.map((day, index) => <div className="calendar-day-heading" key={day}><span>{day}</span><strong className={index === 1 ? 'date-current' : ''}>{16 + index}</strong></div>)}
        {hours.map((hour, index) => <div className="hour-label" key={hour} style={{ gridRow: index + 2 }}>{hour}</div>)}
        {weekdays.map((day, index) => <div className="calendar-day-column" key={day} style={{ gridColumn: index + 2, gridRow: '2 / 11' }}>{timetable.filter((event) => event.day === index).map((event) => <article draggable className={`calendar-event event-${event.color}`} key={event.id} style={{ top: `${(event.start - 8) * 84}px`, height: `${event.duration * 84 - 7}px` }}><strong>{event.subject}</strong><span>{formatTime(event.start)} – {formatTime(event.start + event.duration)}</span><small>{event.className} · {event.room}</small></article>)}</div>)}
      </div></div>
      <div className="calendar-legend"><span><i className="legend-blue" /> Sciences & maths</span><span><i className="legend-pink" /> Langues & lettres</span><span><i className="legend-green" /> Sciences</span><span className="demo-inline">Glisser-déposer disponible</span></div>
    </section>
  </>
}
