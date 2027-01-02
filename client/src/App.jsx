import { useMemo, useState } from 'react'
import './App.css'
import Icon from './components/Icon'
import { Avatar, Modal } from './components/Common'
import DashboardPage from './pages/DashboardPage'
import TimetablePage from './pages/TimetablePage'
import DirectoryPage from './pages/DirectoryPage'
import OperationsPage from './pages/OperationsPage'
import PublicationsPage from './pages/PublicationsPage'
import StatisticsPage from './pages/StatisticsPage'
import ConstraintsPage from './pages/ConstraintsPage'

const navigation = [
  { id: 'dashboard', label: 'Vue d’ensemble', icon: 'grid' },
  { id: 'timetable', label: 'Emploi du temps', icon: 'calendar' },
  { id: 'classes', label: 'Classes', icon: 'users' },
  { id: 'resources', label: 'Matières & enseignants', icon: 'book' },
  { id: 'rooms', label: 'Salles', icon: 'map' },
  { id: 'absences', label: 'Indisponibilités', icon: 'clock' },
  { id: 'replacements', label: 'Remplacements', icon: 'refresh' },
  { id: 'publications', label: 'Publications', icon: 'shield' },
  { id: 'statistics', label: 'Statistiques', icon: 'activity' },
  { id: 'constraints', label: 'Contraintes', icon: 'shield' },
]

const modalConfigs = {
  course: { title: 'Ajouter un cours', description: 'Planifiez une séance dans l’emploi du temps.', submitLabel: 'Ajouter le cours', fields: [
    { name: 'subject', label: 'Matière', type: 'select', options: ['Mathématiques', 'Français', 'Sciences', 'Histoire-Géo', 'Anglais', 'Arts plastiques'], required: true },
    { name: 'className', label: 'Classe', type: 'select', options: ['6ème A', '6ème B', '5ème A', '4ème A', '3ème A', '2nde A'], required: true },
    { name: 'teacher', label: 'Enseignant', type: 'select', options: ['Nadia Benali', 'Karim Haddad', 'Sophie Martin', 'Youssef Amrani', 'Claire Dubois'], required: true },
    { name: 'room', label: 'Salle', type: 'select', options: ['Salle 204', 'Laboratoire 1', 'Salle informatique', 'Gymnase'], required: true },
    { name: 'day', label: 'Jour', type: 'select', options: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'], required: true },
    { name: 'time', label: 'Heure', type: 'time', required: true },
  ] },
  classes: { title: 'Nouvelle classe', description: 'Créez un groupe avec son enseignant principal.', submitLabel: 'Créer la classe', fields: [
    { name: 'name', label: 'Nom de la classe', placeholder: 'Ex. 6ème C', required: true },
    { name: 'level', label: 'Niveau', type: 'select', options: ['Collège', 'Lycée'], required: true },
    { name: 'students', label: 'Effectif', type: 'number', required: true },
    { name: 'teacher', label: 'Enseignant principal', type: 'select', options: ['Nadia Benali', 'Karim Haddad', 'Sophie Martin', 'Youssef Amrani', 'Claire Dubois'], required: true },
  ] },
  resources: { title: 'Ajouter une ressource', description: 'Ajoutez une matière ou créez un enseignant.', submitLabel: 'Ajouter', fields: [
    { name: 'type', label: 'Type', type: 'select', options: ['Matière', 'Enseignant'], required: true },
    { name: 'name', label: 'Nom', placeholder: 'Nom de la ressource', required: true },
    { name: 'details', label: 'Détails', type: 'textarea', placeholder: 'Volume horaire, matières, classes…', full: true },
  ] },
  rooms: { title: 'Nouvelle salle', description: 'Déclarez une salle ou un équipement pédagogique.', submitLabel: 'Ajouter la salle', fields: [
    { name: 'name', label: 'Nom', placeholder: 'Ex. Salle 206', required: true },
    { name: 'type', label: 'Type', type: 'select', options: ['Salle de classe', 'Laboratoire', 'Salle informatique', 'Gymnase'], required: true },
    { name: 'capacity', label: 'Capacité', type: 'number', required: true },
    { name: 'equipment', label: 'Équipements', type: 'textarea', placeholder: 'Projecteur, tableau interactif…', full: true },
  ] },
  absences: { title: 'Déclarer une indisponibilité', description: 'Informez l’administration de vos créneaux indisponibles.', submitLabel: 'Déclarer', fields: [
    { name: 'teacher', label: 'Enseignant', type: 'select', options: ['Nadia Benali', 'Karim Haddad', 'Sophie Martin', 'Youssef Amrani', 'Claire Dubois'], required: true },
    { name: 'date', label: 'Date', type: 'date', required: true },
    { name: 'period', label: 'Période', type: 'select', options: ['Toute la journée', 'Matin', 'Après-midi'], required: true },
    { name: 'reason', label: 'Motif', type: 'textarea', placeholder: 'Formation, rendez-vous…', full: true },
  ] },
  replacements: { title: 'Proposer un remplacement', description: 'Sélectionnez un enseignant disponible sur le créneau.', submitLabel: 'Proposer', fields: [
    { name: 'absent', label: 'Enseignant absent', type: 'select', options: ['Youssef Amrani', 'Sophie Martin', 'Nadia Benali'], required: true },
    { name: 'replacement', label: 'Remplaçant', type: 'select', options: ['Thomas Leroy', 'Claire Dubois', 'Karim Haddad'], required: true },
    { name: 'date', label: 'Date', type: 'date', required: true },
    { name: 'className', label: 'Classe', type: 'select', options: ['4ème A', '5ème A', '6ème A', '2nde A'], required: true },
  ] },
  constraint: { title: 'Nouvelle contrainte', description: 'Définissez une règle obligatoire ou une préférence de qualité.', submitLabel: 'Ajouter la règle', fields: [
    { name: 'name', label: 'Nom de la règle', placeholder: 'Ex. Pas de cours après 16 h', required: true },
    { name: 'category', label: 'Type', type: 'select', options: ['Obligatoire', 'Préférence'], required: true },
    { name: 'weight', label: 'Poids', type: 'select', options: ['Bloquant', 'Score 25%', 'Score 20%', 'Score 15%'], required: true },
    { name: 'detail', label: 'Description', type: 'textarea', placeholder: 'Décrire précisément la règle…', full: true, required: true },
  ] },
}

function App() {
  const [page, setPage] = useState('dashboard')
  const [role, setRole] = useState('Administration')
  const [modalType, setModalType] = useState(null)
  const [toast, setToast] = useState('')
  const activePage = navigation.find((item) => item.id === page)
  const modal = modalType ? modalConfigs[modalType] : null

  const notify = (message) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2600)
  }

  const submitModal = (event) => {
    event.preventDefault()
    setModalType(null)
    notify(modal?.title?.startsWith('Ajouter') || modal?.title?.startsWith('Nouvelle') ? 'Ressource ajoutée avec succès' : 'Modification enregistrée')
  }

  const pageContent = useMemo(() => {
    if (page === 'dashboard') return <DashboardPage setPage={setPage} />
    if (page === 'timetable') return <TimetablePage openModal={setModalType} notify={notify} />
    if (['classes', 'resources', 'rooms'].includes(page)) return <DirectoryPage type={page} openModal={setModalType} />
    if (['absences', 'replacements'].includes(page)) return <OperationsPage type={page} openModal={setModalType} notify={notify} />
    if (page === 'publications') return <PublicationsPage notify={notify} />
    if (page === 'statistics') return <StatisticsPage />
    if (page === 'constraints') return <ConstraintsPage openModal={setModalType} />
    return null
  }, [page])

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => setPage('dashboard')}><span className="brand-mark"><span /><span /><span /><span /></span><span className="brand-name">smart<span>timetable</span><small>ESPACE ÉTABLISSEMENT</small></span></button>
        <div className="school-switcher"><span className="school-avatar">L</span><span><strong>Les Lumières</strong><small>Établissement scolaire</small></span><Icon name="chevron" size={16} /></div>
        <p className="nav-label">MENU PRINCIPAL</p>
        <nav className="main-nav" aria-label="Navigation principale">{navigation.map((item) => <button key={item.id} className={`nav-item ${page === item.id ? 'nav-active' : ''}`} onClick={() => setPage(item.id)}><Icon name={item.icon} size={19} /><span>{item.label}</span></button>)}</nav>
        <div className="sidebar-bottom"><div className="help-card"><span className="help-icon">?</span><strong>Besoin d’aide ?</strong><p>Notre équipe est là pour vous accompagner.</p><button>Centre d’assistance <Icon name="chevron" size={14} /></button></div><div className="sidebar-profile"><Avatar initials="SB" color="blue" /><span><strong>Samira Benali</strong><small>{role}</small></span></div></div>
      </aside>
      <main className="main-area">
        <header className="topbar"><div className="breadcrumbs"><span>Les Lumières</span><Icon name="chevron" size={14} /><strong>{activePage?.label}</strong></div><div className="topbar-actions"><select className="role-select" value={role} onChange={(event) => setRole(event.target.value)} aria-label="Changer de rôle"><option>Administration</option><option>Direction</option><option>Enseignant</option><option>Elève</option><option>Parent</option></select><button className="icon-button notification-button" aria-label="Notifications"><Icon name="bell" size={19} /><i /></button><div className="topbar-user"><Avatar initials="SB" color="blue" small /><span>Samira Benali</span></div></div></header>
        <div className="page-content">{pageContent}<footer className="app-footer"><span>© 2026 SmartTimetable</span><span>Interface frontend · données fictives</span><span>Version 1.0</span></footer></div>
      </main>
      <Modal open={Boolean(modal)} title={modal?.title} description={modal?.description} submitLabel={modal?.submitLabel} fields={modal?.fields || []} onClose={() => setModalType(null)} onSubmit={submitModal} />
      {toast && <div className="toast"><Icon name="check" size={16} /> {toast}</div>}
    </div>
  )
}

export default App
