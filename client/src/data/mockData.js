export const classes = [
  { id: 1, name: '6ème A', level: 'Collège', students: 28, teacher: 'Nadia Benali', room: 'Salle 204', color: 'blue' },
  { id: 2, name: '6ème B', level: 'Collège', students: 26, teacher: 'Karim Haddad', room: 'Salle 205', color: 'purple' },
  { id: 3, name: '5ème A', level: 'Collège', students: 30, teacher: 'Sophie Martin', room: 'Salle 108', color: 'green' },
  { id: 4, name: '4ème A', level: 'Collège', students: 27, teacher: 'Youssef Amrani', room: 'Salle 112', color: 'orange' },
  { id: 5, name: '3ème A', level: 'Collège', students: 29, teacher: 'Claire Dubois', room: 'Salle 302', color: 'pink' },
  { id: 6, name: '2nde A', level: 'Lycée', students: 32, teacher: 'Thomas Leroy', room: 'Salle 205', color: 'teal' },
]

export const subjects = [
  { id: 1, name: 'Mathématiques', short: 'MATH', weeklyHours: 5, teacherCount: 5, color: 'blue', icon: 'plus' },
  { id: 2, name: 'Français', short: 'FR', weeklyHours: 4, teacherCount: 4, color: 'pink', icon: 'quote' },
  { id: 3, name: 'Sciences', short: 'SCI', weeklyHours: 4, teacherCount: 3, color: 'green', icon: 'flask' },
  { id: 4, name: 'Histoire-Géo', short: 'HG', weeklyHours: 3, teacherCount: 3, color: 'orange', icon: 'globe' },
  { id: 5, name: 'Anglais', short: 'EN', weeklyHours: 3, teacherCount: 3, color: 'purple', icon: 'language' },
  { id: 6, name: 'Arts plastiques', short: 'ART', weeklyHours: 2, teacherCount: 2, color: 'teal', icon: 'palette' },
]

export const teachers = [
  { id: 1, name: 'Nadia Benali', subject: 'Mathématiques', classes: '6ème A, 5ème A', initials: 'NB', color: 'blue', load: 18, availability: 'Disponible' },
  { id: 2, name: 'Karim Haddad', subject: 'Sciences', classes: '6ème B, 4ème A', initials: 'KH', color: 'green', load: 16, availability: 'Disponible' },
  { id: 3, name: 'Sophie Martin', subject: 'Français', classes: '5ème A, 3ème A', initials: 'SM', color: 'pink', load: 19, availability: 'Disponible' },
  { id: 4, name: 'Youssef Amrani', subject: 'Histoire-Géo', classes: '4ème A, 2nde A', initials: 'YA', color: 'orange', load: 15, availability: 'Indisponible vendredi' },
  { id: 5, name: 'Claire Dubois', subject: 'Anglais', classes: '3ème A, 1ère A', initials: 'CD', color: 'purple', load: 17, availability: 'Disponible' },
]

export const rooms = [
  { id: 1, name: 'Salle 204', type: 'Salle de classe', capacity: 32, floor: '1er étage', equipment: 'Projecteur, tableau', status: 'Disponible' },
  { id: 2, name: 'Laboratoire 1', type: 'Laboratoire', capacity: 24, floor: 'Rez-de-chaussée', equipment: 'Paillasses, microscopes', status: 'Disponible' },
  { id: 3, name: 'Salle informatique', type: 'Salle informatique', capacity: 28, floor: '2ème étage', equipment: '24 postes, vidéoprojecteur', status: 'Maintenance' },
  { id: 4, name: 'Gymnase', type: 'Gymnase', capacity: 80, floor: 'Annexe', equipment: 'Vestiaires, gradins', status: 'Disponible' },
]

export const timetable = [
  { id: 1, day: 0, start: 8, duration: 1.5, subject: 'Mathématiques', teacher: 'N. Benali', room: 'Salle 204', className: '6ème A', color: 'blue' },
  { id: 2, day: 0, start: 10, duration: 1, subject: 'Français', teacher: 'S. Martin', room: 'Salle 108', className: '5ème A', color: 'pink' },
  { id: 3, day: 0, start: 13, duration: 1.5, subject: 'Sciences', teacher: 'K. Haddad', room: 'Labo 1', className: '6ème B', color: 'green' },
  { id: 4, day: 1, start: 8.5, duration: 1, subject: 'Histoire-Géo', teacher: 'Y. Amrani', room: 'Salle 112', className: '4ème A', color: 'orange' },
  { id: 5, day: 1, start: 10, duration: 1.5, subject: 'Mathématiques', teacher: 'T. Leroy', room: 'Salle 205', className: '2nde A', color: 'blue' },
  { id: 6, day: 2, start: 8, duration: 1, subject: 'Sciences', teacher: 'K. Haddad', room: 'Labo 1', className: '6ème A', color: 'green' },
  { id: 7, day: 2, start: 13, duration: 1.5, subject: 'Mathématiques', teacher: 'N. Benali', room: 'Salle 204', className: '6ème A', color: 'blue' },
  { id: 8, day: 3, start: 10.5, duration: 1, subject: 'Informatique', teacher: 'M. Bernard', room: 'Salle info', className: '2nde A', color: 'teal' },
  { id: 9, day: 4, start: 8, duration: 1.5, subject: 'Anglais', teacher: 'C. Dubois', room: 'Salle 302', className: '3ème A', color: 'purple' },
]

export const absences = [
  { id: 1, teacher: 'Youssef Amrani', date: '2026-12-08', period: 'Toute la journée', reason: 'Formation', status: 'Validée' },
  { id: 2, teacher: 'Sophie Martin', date: '2026-12-11', period: 'Après-midi', reason: 'Rendez-vous médical', status: 'En attente' },
]

export const replacements = [
  { id: 1, absent: 'Youssef Amrani', replacement: 'Thomas Leroy', className: '4ème A', subject: 'Histoire-Géo', date: '08 décembre 2026', status: 'Proposé' },
  { id: 2, absent: 'Sophie Martin', replacement: 'Claire Dubois', className: '5ème A', subject: 'Français', date: '11 décembre 2026', status: 'À valider' },
]
