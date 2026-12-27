import { Button, Card } from "@heroui/react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** ‹ Aralık 2026 › : ay ya da yıl gezgini */
export function DonemSecici({ baslik, birim = "ay", geri, ileri }: { baslik: string; birim?: "ay" | "yıl"; geri: () => void; ileri?: () => void }) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="sm" isIconOnly aria-label={`Önceki ${birim}`} onPress={geri}>
        <ChevronLeft className="size-4" />
      </Button>
      <span className="min-w-28 text-center text-sm font-semibold tabular-nums">{baslik}</span>
      <Button variant="ghost" size="sm" isIconOnly aria-label={`Sonraki ${birim}`} isDisabled={!ileri} onPress={ileri}>
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

/** Büyük tutar kutusu */
export function TutarKarti({ baslik, tutar, aciklama }: { baslik: string; tutar: React.ReactNode; aciklama?: React.ReactNode }) {
  return (
    <Card>
      <Card.Header>
        <Card.Description>{baslik}</Card.Description>
        <div className="text-2xl font-bold tracking-tight tabular-nums">{tutar}</div>
      </Card.Header>
      {aciklama ? <Card.Content className="text-sm text-muted">{aciklama}</Card.Content> : null}
    </Card>
  );
}
