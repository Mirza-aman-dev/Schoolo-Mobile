import { createContext } from 'react';

export const TeacherContext = createContext({
  currentUser: null,
  assignedClasses: [],
  selectedClass: null,
  setSelectedClass: () => {},
});
