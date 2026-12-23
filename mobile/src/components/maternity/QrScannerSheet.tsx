import React, { useEffect, useRef, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from './MaternalIcon';
import { MButton } from './MaternalUI';
import { useTranslation } from '@/hooks/useTranslation';
import { doctorCodeFromUrl, normalizeDoctorCode } from '@/api/careLinks';
import { maternity as m } from '@/theme/maternity';

/**
 * Full-screen camera that reads a doctor's invite QR (geneorx://join?code=…) and hands back the code.
 * A plain 8-character code printed as a QR is accepted too. Anything else shows a short message.
 */
export const QrScannerSheet: React.FC<{ visible: boolean; onClose: () => void; onCode: (code: string) => void }> = ({ visible, onClose, onCode }) => {
  const { t } = useTranslation();
  const [permission, requestPermission] = useCameraPermissions();
  const [bad, setBad] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    if (!visible) return;
    done.current = false;
    setBad(false);
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [visible, permission?.granted]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScanned = ({ data }: { data: string }) => {
    if (done.current) return;
    const plain = normalizeDoctorCode(data);
    const code = doctorCodeFromUrl(data) ?? (/^[A-Z0-9]{8}$/.test(plain) ? plain : null);
    if (!code) { setBad(true); return; }
    done.current = true;
    onCode(code);
    onClose();
  };

  return <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.title}>{t('maternal.scan_title')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={styles.close}><MaternalIcon name="close" size={22} color="#FFFFFF" strokeWidth={2.2} /></Pressable>
      </View>
      {permission?.granted ? <View style={styles.cameraWrap}>
        <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={visible ? onScanned : undefined} />
        <View pointerEvents="none" style={styles.frame} />
      </View> : <View style={[styles.cameraWrap, styles.denied]}>
        <Text style={styles.deniedText}>{t('maternal.scan_denied')}</Text>
        <MButton title={t('maternal.scan_allow')} variant="outline" onPress={() => { if (permission?.canAskAgain === false) void Linking.openSettings(); else void requestPermission(); }} />
      </View>}
      <Text style={styles.help}>{bad ? t('maternal.scan_bad') : t('maternal.scan_help')}</Text>
    </SafeAreaView>
  </Modal>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#140B18', padding: 20, gap: 16 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontSize: 18, lineHeight: 24, fontWeight: '700', color: '#FFFFFF' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  cameraWrap: { flex: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000000' },
  frame: { position: 'absolute', alignSelf: 'center', top: '25%', width: 230, height: 230, borderRadius: 24, borderWidth: 3, borderColor: m.lavender },
  denied: { alignItems: 'stretch', justifyContent: 'center', padding: 24, gap: 16, backgroundColor: '#2A1E30' },
  deniedText: { fontSize: 15, lineHeight: 22, color: '#FFFFFF', textAlign: 'center' },
  help: { fontSize: 15, lineHeight: 22, color: '#E8DDEE', textAlign: 'center' },
});
