import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { getEntitlements } from '@/features/paywall/entitlements';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { buildVetReportHtml, type PdfTemplateInput } from './pdfTemplate';

export type GeneratePdfResult =
  | { status: 'shared'; uri: string }
  | { status: 'gated' }
  | { status: 'empty' }
  | { status: 'unavailable' };

export interface GeneratePdfDeps {
  isPro: boolean;
  pdfFreeUsed: boolean;
  markPdfFreeUsed: () => void;
  printToFile: (html: string) => Promise<{ uri: string }>;
  isSharingAvailable: () => Promise<boolean>;
  sharePdf: (uri: string, dialogTitle: string) => Promise<void>;
}

function getDefaultDeps(): GeneratePdfDeps {
  const state = useAppPrefsStore.getState();
  const isPro = typeof __DEV__ !== 'undefined' && __DEV__ && state.devProOverride;
  return {
    isPro,
    pdfFreeUsed: state.pdfFreeUsed,
    markPdfFreeUsed: state.markPdfFreeUsed,
    printToFile: async (html) => Print.printToFileAsync({ html }),
    isSharingAvailable: () => Sharing.isAvailableAsync(),
    sharePdf: async (uri, dialogTitle) => {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
        dialogTitle,
      });
    },
  };
}

export async function generateAndShareVetPdf(
  input: PdfTemplateInput,
  depsOverride?: Partial<GeneratePdfDeps>,
): Promise<GeneratePdfResult> {
  if (input.records.length === 0) {
    return { status: 'empty' };
  }

  const deps: GeneratePdfDeps = {
    ...getDefaultDeps(),
    ...depsOverride,
  };

  const entitlements = getEntitlements(deps.isPro);
  if (!entitlements.canExportPdf(deps.pdfFreeUsed)) {
    return { status: 'gated' };
  }

  const html = buildVetReportHtml(input);
  const { uri } = await deps.printToFile(html);

  const canShare = await deps.isSharingAvailable();
  if (!canShare) {
    return { status: 'unavailable' };
  }

  await deps.sharePdf(uri, input.labels.reportTitle);

  if (!deps.isPro && !deps.pdfFreeUsed) {
    deps.markPdfFreeUsed();
  }

  return { status: 'shared', uri };
}
