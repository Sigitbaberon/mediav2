
import { SystemConfig } from '../../contexts/types';
import { getSystemConfigFromFile, saveSystemConfigToFile } from './fileDatabaseService';

// Function to get the current configuration
export const getConfig = (): SystemConfig => {
    return getSystemConfigFromFile();
};

// Function to save the configuration
export const saveConfig = (newConfig: SystemConfig): void => {
    saveSystemConfigToFile(newConfig);
};
