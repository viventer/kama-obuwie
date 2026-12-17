"use client";

import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import { addToMerchantCenterAction } from "../actions";
import { OfferWithId } from "../schemas";
import SelectOfferDialog from "./SelectOfferDialog";

export default function AddOfferToGMCButton({
  offers,
}: {
  offers: OfferWithId[];
}) {
  const [selectedOfferId, setSelectedOfferId] = useState("");
  const [titleDialogOpen, setTitleDialogOpen] = useState(false);
  const [gmcTitle, setGmcTitle] = useState("");
  const { showToast } = useToast();
  const runAction = useRunAction({ loading: true });

  const openTitleDialog = () => {
    const selectedOffer = offers.find((offer) => offer.id === selectedOfferId);
    if (!selectedOffer) return;
    setGmcTitle(selectedOffer.merchantCenterData?.title ?? selectedOffer.title);
    setTitleDialogOpen(true);
  };

  const addOfferToGMC = async () => {
    if (!selectedOfferId) return;

    const title = gmcTitle.trim();
    if (title.length < 3) {
      showToast("Tytuł musi mieć co najmniej 3 znaki.", "error");
      return;
    }

    const added = await runAction(
      addToMerchantCenterAction({ offerId: selectedOfferId, title }),
    );
    if (!added) return;
    setTitleDialogOpen(false);
    showToast("Oferta dodana do Google Merchant Center", "success");
  };

  return (
    <>
      <SelectOfferDialog
        availableOffers={offers}
        setSelectedOfferId={setSelectedOfferId}
        selectedOfferId={selectedOfferId}
        onConfirm={openTitleDialog}
        actionText="Dodaj do GMC"
      />
      <Dialog open={titleDialogOpen} onOpenChange={setTitleDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tytuł oferty dla Google Merchant Center</DialogTitle>
            <DialogDescription>
              Tytuł zostanie użyty przy tworzeniu produktu w Google Merchant
              Center. Możesz go zmienić bez wpływu na tytuł oferty w bazie.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="gmc-title">Tytuł</Label>
            <Input
              id="gmc-title"
              value={gmcTitle}
              onChange={(event) => setGmcTitle(event.target.value)}
              maxLength={140}
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant={"destructive"}>Anuluj</Button>
            </DialogClose>
            <Button onClick={addOfferToGMC}>Dodaj do GMC</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
