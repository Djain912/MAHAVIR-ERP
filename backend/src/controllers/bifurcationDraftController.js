/**
 * Bifurcation Draft Controller
 * Save / Load / Delete draft bifurcation data
 * Safe: does NOT touch CashCollection or any other model
 */

import BifurcationDraft from '../models/BifurcationDraft.js';

/**
 * Save (upsert) bifurcation draft for a collection
 * POST /api/cash-collections/:id/draft
 */
export const saveDraft = async (req, res) => {
  try {
    const { id: collectionId } = req.params;
    const {
      cashAllocations,
      chequeAllocations,
      creditAllocations,
      creditReceivedAllocations,
      bounceReceivedAllocations,
      billCancelledAllocations,
      editDenominations,
      denominationSource,
      activeTab
    } = req.body;

    const draft = await BifurcationDraft.findOneAndUpdate(
      { collectionId },
      {
        collectionId,
        cashAllocations: cashAllocations || [],
        chequeAllocations: chequeAllocations || [],
        creditAllocations: creditAllocations || [],
        creditReceivedAllocations: creditReceivedAllocations || [],
        bounceReceivedAllocations: bounceReceivedAllocations || [],
        billCancelledAllocations: billCancelledAllocations || [],
        editDenominations: editDenominations || null,
        denominationSource: denominationSource || null,
        activeTab: activeTab || 'cheque',
        savedAt: new Date()
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({ success: true, savedAt: draft.savedAt });
  } catch (error) {
    console.error('[BifurcationDraft] Save error:', error);
    res.status(500).json({ success: false, message: 'Failed to save draft' });
  }
};

/**
 * Get bifurcation draft for a collection
 * GET /api/cash-collections/:id/draft
 */
export const getDraft = async (req, res) => {
  try {
    const { id: collectionId } = req.params;

    const draft = await BifurcationDraft.findOne({ collectionId }).lean();

    if (!draft) {
      return res.json({ success: true, draft: null });
    }

    res.json({ success: true, draft });
  } catch (error) {
    console.error('[BifurcationDraft] Get error:', error);
    res.status(500).json({ success: false, message: 'Failed to get draft' });
  }
};

/**
 * Delete bifurcation draft after successful save
 * DELETE /api/cash-collections/:id/draft
 */
export const deleteDraft = async (req, res) => {
  try {
    const { id: collectionId } = req.params;

    await BifurcationDraft.deleteOne({ collectionId });

    res.json({ success: true, message: 'Draft deleted' });
  } catch (error) {
    console.error('[BifurcationDraft] Delete error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete draft' });
  }
};
