import { createContext } from 'react';

export const ParentContext = createContext({
  currentUser: null,
  childrenList: [],
  selectedChild: null,
  setSelectedChild: () => {},
});
