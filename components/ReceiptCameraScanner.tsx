import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Alert,
  Platform,
  NativeModules,
  Linking,
  TextInput,
  ScrollView,
} from 'react-native';
import { CameraView, useCameraPermissions, CameraType } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import {
  X,
  Zap,
  ZapOff,
  FlipHorizontal,
  Image as ImageIcon,
  Camera,
  Settings,
  Sparkles,
  WifiOff,
  AlertCircle,
  Check,
  Trash2,
} from 'lucide-react-native';
import tw from 'twrnc';
import { parseReceipt, ParsedReceipt, generateFormattedNotes } from '../utils/ReceiptParser';
import { useTheme } from '../context/ThemeContext';
import { FinanceService } from '../services/FinanceService';
import { resolveOcrSpaceApiKey, scanReceiptHybrid } from '../services/ReceiptScannerService';

interface Props {
  visible: boolean;
  onClose: () => void;
  onScanSuccess: (parsedReceipt: ParsedReceipt) => void;
}

export const ReceiptCameraScanner: React.FC<Props> = ({
  visible,
  onClose,
  onScanSuccess,
}) => {
  const { accentColor, textOnAccent, currencySymbol } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [enableTorch, setEnableTorch] = useState(false);
  const [receiptMode, setReceiptMode] = useState<'long' | 'standard'>('long');
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Preparing receipt scanner...');
  const [scanError, setScanError] = useState<string | null>(null);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);
  const [showSamplesPanel, setShowSamplesPanel] = useState(false);
  const [useWebCamera, setUseWebCamera] = useState(false);

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [hasSavedApiKey, setHasSavedApiKey] = useState(false);
  const [preferOnline, setPreferOnline] = useState(true);

  const cameraRef = useRef<CameraView>(null);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    if (visible) {
      setScanError(null);
      setShowSamplesPanel(false);
      setUseWebCamera(false);
      const currentKey = resolveOcrSpaceApiKey();
      setApiKeyInput(FinanceService.getOcrSpaceApiKey());
      setHasSavedApiKey(Boolean(currentKey));
    }
    return () => {
      isMounted.current = false;
    };
  }, [visible]);

  const isNativeOCRSupported = Platform.OS !== 'web' && Boolean(NativeModules.TextRecognition);
  const onlineReady = preferOnline && hasSavedApiKey;

  const notifyHapticSuccess = () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
  };

  const handleSaveApiKey = () => {
    const trimmed = apiKeyInput.trim();
    FinanceService.updateOcrSpaceApiKey(trimmed);
    const resolved = resolveOcrSpaceApiKey();
    setHasSavedApiKey(Boolean(resolved));
    setShowSettingsPanel(false);
    setScanError(null);
  };

  const handleClearApiKey = () => {
    setApiKeyInput('');
    FinanceService.updateOcrSpaceApiKey('');
    const envFallback = resolveOcrSpaceApiKey();
    setHasSavedApiKey(Boolean(envFallback));
  };

  const handleUseDemoSample = (sampleType: 'mart' | 'meralco' | 'cafe') => {
    const todayIso = new Date().toISOString().split('T')[0];

    if (sampleType === 'meralco') {
      const sampleMeralcoOcr = `MERALCO
MANILA ELECTRIC COMPANY
Account No: 1234-5678-9012
Bill Date: 2026-08-15
Due Date: 2026-09-02

BREAKDOWN OF ELECTRICITY CHARGES
Generation 173598
Transmission 30154
System Loss 16047
Distribution (Meralco) 41862
Senior Citizen 2
Government Taxes 31577
Universal Charges 6657
FIT-All (Renewable) 4163
GEA-All (Renewable) 768
Lifeline 207
Other Charges 2458

PLEASE PAY ₱ 307493`;
      const parsed = parseReceipt({ text: sampleMeralcoOcr, blocks: [] }, currencySymbol);
      notifyHapticSuccess();
      onScanSuccess({ ...parsed, sourceEngine: 'demo' });
      onClose();
      return;
    }

    if (sampleType === 'cafe') {
      const demoItems = [
        { id: `item_1_${Date.now()}`, description: 'Caffe Latte Grande', price: 195.0 },
        { id: `item_2_${Date.now()}`, description: 'Caramel Macchiato Grande', price: 185.0 },
      ];
      const parsed: ParsedReceipt = {
        merchant: 'SAMPLE CAFE',
        date: todayIso,
        totalAmount: 380.0,
        items: demoItems,
        categoryHint: 'Food',
        sourceEngine: 'demo',
        filteredLinesCount: 4,
        rawText: 'SAMPLE CAFE\nCaffe Latte Grande 195.00\nCaramel Macchiato Grande 185.00\nTotal 380.00',
        formattedNotes: generateFormattedNotes('SAMPLE CAFE', todayIso, 380.0, demoItems, currencySymbol),
      };
      notifyHapticSuccess();
      onScanSuccess(parsed);
      onClose();
      return;
    }

    const sampleMartOcr = `SAMPLE MART
DEMO RETAIL CORPORATION
123 Sample Avenue, Demo City
VAT-REG TIN 000-000-000-00000
Sales Invoice
SI#0000000001
PHP
2 X 61.75
Fabric Conditioner 123.50 V
2 X 96.00
Laundry Detergent 192.00 V
2 X 26.00
Cleaning Sponge 52.00 V
4 X 25.25
Instant Noodles Pack 101.00 V
Fresh Milk 1L 100.00 NV
Brown Sugar 1kg 73.00 V
Cooking Oil 80.00 V
Canned Sardines 48.00 V
Subtotal 769.50
Discount 0.00
VAT 0.00
Total 769.50
Cash Tendered 1,000.00
Change Due 230.50
Thank you for shopping!`;
    const martParsed = parseReceipt({
      text: sampleMartOcr,
      blocks: [{ text: 'SAMPLE MART', lines: [{ text: 'SAMPLE MART', frame: { top: 10, left: 10, width: 120, height: 20 } }] }],
    }, currencySymbol);
    notifyHapticSuccess();
    onScanSuccess({ ...martParsed, categoryHint: 'Groceries', sourceEngine: 'demo' });
    onClose();
  };

  const processImage = async (
    imageUri: string,
    isTemporaryCapture: boolean,
    base64?: string | null,
    mimeType?: string
  ) => {
    try {
      if (!isMounted.current) return;
      setScanError(null);
      setIsProcessing(true);
      setStatusMessage(
        onlineReady
          ? 'Scanning receipt with free online OCR.space Engine 2...'
          : Platform.OS === 'web'
          ? 'Preprocessing receipt & running local Web OCR...'
          : 'Reading receipt with on-device ML Kit...'
      );

      const parsed = await scanReceiptHybrid({
        imageUri,
        base64: onlineReady ? base64 : undefined,
        mimeType,
        currencySymbol,
        preferOnline,
        onStatus: (msg) => {
          if (isMounted.current) setStatusMessage(msg);
        },
      });

      if (!isMounted.current) return;

      if (parsed.items.length === 0 && parsed.totalAmount === 0) {
        const msg = 'No items or total could be extracted from this image. Try better lighting or add a free OCR.space key in Settings.';
        setScanError(msg);
        if (Platform.OS !== 'web') {
          Alert.alert('Receipt Scan Incomplete', msg);
        }
        return;
      }

      notifyHapticSuccess();
      onScanSuccess(parsed);
      onClose();
    } catch (error) {
      console.error('Receipt recognition error:', error);
      if (!isMounted.current) return;
      const msg = (error as Error).message || 'Could not recognize receipt.';
      setScanError(msg);
      if (Platform.OS !== 'web') {
        Alert.alert('Scan Failed', msg);
      }
    } finally {
      if (isMounted.current) {
        setIsProcessing(false);
      }
      if (isTemporaryCapture) {
        try {
          await FileSystem.deleteAsync(imageUri, { idempotent: true });
        } catch {}
      }
    }
  };

  const handleCapture = async () => {
    if (!cameraRef.current || isProcessing) return;

    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch {}
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.65,
        base64: onlineReady,
        skipProcessing: false,
      });

      if (photo?.uri) {
        await processImage(photo.uri, true, onlineReady ? photo.base64 : undefined, 'image/jpeg');
      } else {
        setScanError('Could not capture photo. Please try again.');
      }
    } catch (err) {
      setScanError((err as Error).message || 'Failed to capture receipt.');
    }
  };

  const handlePickFromGallery = async () => {
    if (isProcessing) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        base64: onlineReady,
        quality: 0.72,
      });

      if (!result.canceled && result.assets && result.assets[0]?.uri) {
        const asset = result.assets[0];
        await processImage(
          asset.uri,
          false,
          onlineReady ? asset.base64 : undefined,
          asset.mimeType || 'image/jpeg'
        );
      }
    } catch (err) {
      setScanError((err as Error).message || 'Could not pick image.');
    }
  };

  const toggleTorch = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setEnableTorch(prev => !prev);
  };

  const toggleCameraFacing = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    setFacing(prev => (prev === 'back' ? 'front' : 'back'));
  };

  if (!visible) return null;

  const showUploadFirstScreen = Platform.OS === 'web' ? !useWebCamera : !permission?.granted;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={tw`flex-1 bg-[#141218] relative`}>
        {showUploadFirstScreen ? (
          <ScrollView
            contentContainerStyle={tw`flex-grow justify-between p-6 pt-12 pb-10`}
            keyboardShouldPersistTaps="handled"
          >
            {/* Top Bar */}
            <View style={tw`flex-row items-center justify-between mb-6`}>
              <TouchableOpacity
                onPress={onClose}
                style={tw`w-10 h-10 rounded-full bg-white/10 items-center justify-center`}
                accessibilityLabel="Close scanner"
              >
                <X size={20} color="#fff" />
              </TouchableOpacity>

              <View
                style={[
                  tw`flex-row items-center px-3 py-1.5 rounded-full border`,
                  onlineReady
                    ? tw`bg-emerald-500/15 border-emerald-400/30`
                    : tw`bg-white/10 border-white/15`,
                ]}
              >
                {onlineReady ? (
                  <Sparkles size={13} color="#34d399" style={tw`mr-1.5`} />
                ) : (
                  <WifiOff size={13} color="#cbd5e1" style={tw`mr-1.5`} />
                )}
                <Text style={tw`text-white text-xs font-bold`}>
                  {onlineReady ? 'Free Online OCR.space + Offline' : '100% Free Offline OCR'}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setShowSettingsPanel(prev => !prev)}
                style={tw`w-10 h-10 rounded-full bg-white/10 items-center justify-center`}
                accessibilityLabel="Scanner Settings"
              >
                <Settings size={18} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* Inline Free OCR.space Settings Panel */}
            {showSettingsPanel && (
              <View style={tw`bg-[#211F26] border border-white/15 rounded-2xl p-4 mb-5`}>
                <Text style={tw`text-white font-bold text-sm mb-1`}>100% Free Hybrid Scanner Settings</Text>
                <Text style={tw`text-slate-300 text-xs leading-4 mb-3`}>
                  Optional: Add a free OCR.space API key (ocr.space/ocrapi — 25,000 free scans/mo, no credit card) for Engine 2 table OCR online, with automatic offline ML Kit / Adaptive Tesseract fallback.
                </Text>

                <View style={tw`flex-row gap-2 mb-3`}>
                  <TouchableOpacity
                    onPress={() => setPreferOnline(true)}
                    style={[
                      tw`flex-1 py-2 rounded-xl items-center border`,
                      preferOnline ? { backgroundColor: accentColor, borderColor: accentColor } : tw`bg-white/5 border-white/15`,
                    ]}
                  >
                    <Text style={[tw`text-xs font-bold`, { color: preferOnline ? textOnAccent : '#cbd5e1' }]}>
                      Online + Offline Fallback
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setPreferOnline(false)}
                    style={[
                      tw`flex-1 py-2 rounded-xl items-center border`,
                      !preferOnline ? { backgroundColor: accentColor, borderColor: accentColor } : tw`bg-white/5 border-white/15`,
                    ]}
                  >
                    <Text style={[tw`text-xs font-bold`, { color: !preferOnline ? textOnAccent : '#cbd5e1' }]}>
                      Offline Only
                    </Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={tw`bg-[#141218] border border-white/15 rounded-xl px-3.5 py-2.5 text-white text-xs font-semibold mb-2.5`}
                  placeholder="Paste free OCR.space API key (optional)"
                  placeholderTextColor="#64748b"
                  value={apiKeyInput}
                  onChangeText={setApiKeyInput}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <View style={tw`flex-row gap-2`}>
                  <TouchableOpacity
                    onPress={handleSaveApiKey}
                    style={[tw`flex-1 flex-row items-center justify-center py-2.5 rounded-xl`, { backgroundColor: accentColor }]}
                  >
                    <Check size={14} color={textOnAccent} style={tw`mr-1`} />
                    <Text style={[tw`text-xs font-bold`, { color: textOnAccent }]}>Save Key</Text>
                  </TouchableOpacity>
                  {apiKeyInput.length > 0 && (
                    <TouchableOpacity
                      onPress={handleClearApiKey}
                      style={tw`px-3.5 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/30 flex-row items-center`}
                    >
                      <Trash2 size={14} color="#fda4af" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {/* Center CTA Card */}
            <View style={tw`items-center justify-center my-auto`}>
              <View style={[tw`w-20 h-20 rounded-full items-center justify-center mb-5`, { backgroundColor: `${accentColor}25` }]}>
                <ImageIcon size={36} color={accentColor} />
              </View>
              <Text style={tw`text-white font-black text-2xl mb-2 text-center`}>
                Scan Receipt or Utility Bill
              </Text>
              <Text style={tw`text-slate-300 text-center text-sm font-medium mb-6 max-w-sm leading-5`}>
                Supports long supermarket receipts and utility bills. Non-item text (TIN, addresses, cashier metadata, card slips) is filtered out automatically before saving to your breakdown.
              </Text>

              {scanError && (
                <View style={tw`w-full max-w-sm bg-rose-500/15 border border-rose-400/35 rounded-2xl p-3.5 mb-5 flex-row items-start`}>
                  <AlertCircle size={18} color="#fda4af" style={tw`mr-2.5 mt-0.5`} />
                  <Text style={tw`text-rose-100 text-xs leading-4 flex-1`}>{scanError}</Text>
                </View>
              )}

              <TouchableOpacity
                onPress={handlePickFromGallery}
                style={[tw`w-full max-w-sm py-4 rounded-2xl items-center mb-3 min-h-[50px] flex-row justify-center shadow-lg`, { backgroundColor: accentColor }]}
              >
                <ImageIcon size={18} color={textOnAccent} style={tw`mr-2`} />
                <Text style={[tw`font-bold text-base`, { color: textOnAccent }]}>
                  Upload Receipt / Bill Image
                </Text>
              </TouchableOpacity>

              {Platform.OS === 'web' ? (
                <TouchableOpacity
                  onPress={() => {
                    if (!permission?.granted) {
                      requestPermission();
                    }
                    setUseWebCamera(true);
                  }}
                  style={tw`w-full max-w-sm py-3.5 rounded-2xl items-center bg-white/10 border border-white/15 mb-3 min-h-[48px] flex-row justify-center`}
                >
                  <Camera size={17} color="#fff" style={tw`mr-2`} />
                  <Text style={tw`text-white font-bold text-sm`}>Use Device Camera</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    if (permission?.canAskAgain) {
                      requestPermission();
                    } else {
                      Linking.openSettings();
                    }
                  }}
                  style={tw`w-full max-w-sm py-3.5 rounded-2xl items-center bg-white/10 border border-white/15 mb-3 min-h-[48px] flex-row justify-center`}
                >
                  <Camera size={17} color="#fff" style={tw`mr-2`} />
                  <Text style={tw`text-white font-bold text-sm`}>
                    {permission?.canAskAgain ? 'Enable Live Camera' : 'Open Camera Settings'}
                  </Text>
                </TouchableOpacity>
              )}

              {__DEV__ && (
                <View style={tw`w-full max-w-sm mt-2`}>
                  <TouchableOpacity
                    onPress={() => setShowSamplesPanel(prev => !prev)}
                    style={tw`py-2.5 items-center`}
                  >
                    <Text style={tw`text-slate-300 text-xs font-bold underline`}>
                      {showSamplesPanel ? 'Hide Sample Receipts' : 'Try Sample Receipt (Dev Test)'}
                    </Text>
                  </TouchableOpacity>

                  {showSamplesPanel && (
                    <View style={tw`flex-row gap-2 mt-1`}>
                      <TouchableOpacity
                        onPress={() => handleUseDemoSample('mart')}
                        style={tw`flex-1 py-2.5 px-2 rounded-xl bg-white/10 border border-white/15 items-center`}
                      >
                        <Text style={tw`text-white text-[11px] font-bold`}>Long Grocery</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleUseDemoSample('meralco')}
                        style={tw`flex-1 py-2.5 px-2 rounded-xl bg-white/10 border border-white/15 items-center`}
                      >
                        <Text style={tw`text-white text-[11px] font-bold`}>Meralco Bill</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleUseDemoSample('cafe')}
                        style={tw`flex-1 py-2.5 px-2 rounded-xl bg-white/10 border border-white/15 items-center`}
                      >
                        <Text style={tw`text-white text-[11px] font-bold`}>Cafe</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}
            </View>

            <TouchableOpacity onPress={onClose} style={tw`py-3 items-center min-h-[44px] justify-center`}>
              <Text style={tw`text-slate-400 font-bold text-sm`}>Cancel</Text>
            </TouchableOpacity>
          </ScrollView>
        ) : (
          <View style={tw`flex-1 relative`}>
            <CameraView
              ref={cameraRef}
              style={tw`flex-1`}
              facing={facing}
              enableTorch={enableTorch}
            >
              <View style={tw`flex-1 justify-between p-6 pt-14 pb-12`}>
                {/* Top Controls Bar */}
                <View style={tw`flex-row justify-between items-center bg-black/50 px-4 py-2.5 rounded-full`}>
                  <TouchableOpacity
                    onPress={() => {
                      if (Platform.OS === 'web') setUseWebCamera(false);
                      else onClose();
                    }}
                    style={tw`w-10 h-10 rounded-full bg-white/20 items-center justify-center`}
                  >
                    <X size={20} color="#fff" />
                  </TouchableOpacity>

                  <Text style={tw`text-white font-bold text-sm tracking-wide`}>Scan Receipt / Bill</Text>

                  <View style={tw`flex-row gap-2`}>
                    <TouchableOpacity onPress={toggleTorch} style={tw`w-10 h-10 rounded-full bg-white/20 items-center justify-center`}>
                      {enableTorch ? <Zap size={18} color="#facc15" /> : <ZapOff size={18} color="#fff" />}
                    </TouchableOpacity>
                    <TouchableOpacity onPress={toggleCameraFacing} style={tw`w-10 h-10 rounded-full bg-white/20 items-center justify-center`}>
                      <FlipHorizontal size={18} color="#fff" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        if (Platform.OS === 'web') setUseWebCamera(false);
                        setShowSettingsPanel(prev => !prev);
                      }}
                      style={tw`w-10 h-10 rounded-full bg-white/20 items-center justify-center`}
                    >
                      <Settings size={17} color="#fff" />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Engine Mode Indicator */}
                <View style={tw`self-center mt-2 flex-row items-center gap-2`}>
                  <View
                    style={[
                      tw`px-3 py-1 rounded-full flex-row items-center`,
                      onlineReady ? tw`bg-emerald-600/90` : tw`bg-black/65`,
                    ]}
                  >
                    {onlineReady ? (
                      <Sparkles size={12} color="#fff" style={tw`mr-1`} />
                    ) : (
                      <WifiOff size={12} color="#fff" style={tw`mr-1`} />
                    )}
                    <Text style={tw`text-white text-[10px] font-bold`}>
                      {onlineReady
                        ? 'Free Online OCR.space + Offline'
                        : isNativeOCRSupported
                        ? 'Offline ML Kit OCR'
                        : 'Local Adaptive Web OCR'}
                    </Text>
                  </View>
                </View>

                {scanError && (
                  <View style={tw`mx-4 mt-2 bg-rose-900/90 border border-rose-400/50 rounded-2xl p-3 flex-row items-center`}>
                    <AlertCircle size={16} color="#fda4af" style={tw`mr-2`} />
                    <Text style={tw`text-white text-xs flex-1`}>{scanError}</Text>
                  </View>
                )}

                {/* Receipt Mode Toggle Pill */}
                <View style={tw`flex-row self-center mt-2 bg-black/60 p-1 rounded-full border border-white/20`}>
                  <TouchableOpacity
                    onPress={() => setReceiptMode('long')}
                    style={[
                      tw`px-3 py-1 rounded-full`,
                      receiptMode === 'long' ? { backgroundColor: accentColor } : tw`bg-transparent`,
                    ]}
                  >
                    <Text style={[tw`text-[11px] font-bold`, receiptMode === 'long' ? { color: textOnAccent } : tw`text-white/80`]}>
                      Long / Supermarket
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setReceiptMode('standard')}
                    style={[
                      tw`px-3 py-1 rounded-full`,
                      receiptMode === 'standard' ? { backgroundColor: accentColor } : tw`bg-transparent`,
                    ]}
                  >
                    <Text style={[tw`text-[11px] font-bold`, receiptMode === 'standard' ? { color: textOnAccent } : tw`text-white/80`]}>
                      Standard
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Viewfinder Target Frame */}
                <View style={tw`items-center justify-center flex-1 my-2`}>
                  <View
                    style={[
                      tw`border-2 border-white/60 rounded-3xl relative overflow-hidden justify-between p-4 bg-black/10`,
                      receiptMode === 'long' ? tw`w-[88%] h-[92%]` : tw`w-[86%] h-80`,
                    ]}
                  >
                    <View style={tw`flex-row justify-between`}>
                      <View style={tw`w-6 h-6 border-t-4 border-l-4 rounded-tl-lg border-white`} />
                      <View style={tw`w-6 h-6 border-t-4 border-r-4 rounded-tr-lg border-white`} />
                    </View>

                    <View style={tw`items-center bg-black/60 px-3.5 py-1.5 rounded-full self-center border border-white/20`}>
                      <Text style={tw`text-white text-xs font-bold tracking-wide`}>
                        {receiptMode === 'long'
                          ? 'Frame full receipt (header to total)'
                          : 'Position receipt inside frame'}
                      </Text>
                    </View>

                    <View style={tw`flex-row justify-between`}>
                      <View style={tw`w-6 h-6 border-b-4 border-l-4 rounded-bl-lg border-white`} />
                      <View style={tw`w-6 h-6 border-b-4 border-r-4 rounded-br-lg border-white`} />
                    </View>
                  </View>
                </View>

                {/* Bottom Action Controls */}
                <View style={tw`flex-row items-center justify-around px-4`}>
                  <TouchableOpacity
                    onPress={handlePickFromGallery}
                    style={tw`w-12 h-12 rounded-full bg-white/20 items-center justify-center border border-white/30`}
                    accessibilityLabel="Upload receipt from photos"
                  >
                    <ImageIcon size={22} color="#fff" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleCapture}
                    disabled={isProcessing}
                    style={tw`w-20 h-20 rounded-full border-4 border-white items-center justify-center p-1 bg-white/30`}
                    accessibilityLabel="Capture receipt photo"
                  >
                    <View style={[tw`w-full h-full rounded-full`, { backgroundColor: accentColor }]} />
                  </TouchableOpacity>

                  <View style={tw`w-12 h-12`} />
                </View>
              </View>
            </CameraView>
          </View>
        )}

        {/* Top-Level Processing Overlay (visible for both Upload and Camera flows) */}
        {isProcessing && (
          <View style={tw`absolute inset-0 bg-black/80 items-center justify-center p-6 z-50`}>
            <View style={tw`bg-[#211F26] p-6 rounded-3xl items-center border border-white/10 shadow-2xl max-w-xs w-full`}>
              <ActivityIndicator size="large" color={accentColor} style={tw`mb-4`} />
              <Text style={tw`text-white font-black text-lg text-center mb-1`}>Scanning Receipt</Text>
              <Text style={tw`text-slate-300 text-xs font-medium text-center leading-4`}>
                {statusMessage}
              </Text>
              <View style={tw`mt-4 px-3 py-1 bg-white/10 rounded-full`}>
                <Text style={tw`text-[11px] font-bold text-slate-300`}>
                  {onlineReady ? 'Free Online OCR.space + Offline' : '100% Free Offline OCR + Classifier'}
                </Text>
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
};
