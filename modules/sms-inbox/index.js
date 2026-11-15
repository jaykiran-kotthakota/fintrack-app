import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

// null on iOS/web, and in builds made before this module existed.
export default Platform.OS === 'android' ? requireOptionalNativeModule('SmsInbox') : null;
