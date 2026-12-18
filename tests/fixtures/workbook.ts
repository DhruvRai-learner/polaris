import {storageAdapter} from '@/data/storage/storage-adapter';
import {createInitialSprintTopics} from '@/domain/gate-tracker-data';
import legacy from '../../content/seed-user-data.json';

// Only tests of previously populated workspaces opt into historical records.
export function restoreWorkbook(completedOnly=false) {
  const result=storageAdapter.importUserData(JSON.stringify({
    ...storageAdapter.exportUserData(),sprintTopics:createInitialSprintTopics(),
    mocks:completedOnly ? legacy.mocks.slice(0,2) : legacy.mocks,
  }));
  if(!result.success) throw new Error(result.message);
}
