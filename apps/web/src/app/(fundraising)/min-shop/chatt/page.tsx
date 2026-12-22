"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageCircle } from "lucide-react";
import { ChatThread, type ChatMessage } from "@/components/chat-thread";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { LoadError } from "@/components/load-error";

interface SellerChatResponse {
  sellerId: string;
  teamId: string;
  messages: ChatMessage[];
}

export default function SellerChatPage() {
  const { locale } = useLocale();
  const t = fundraisingPages.myShopChat[locale];
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const { toast } = useToast();
  const loadedOnce = useRef(false);

  const load = useCallback(async () => {
    const { ok, data } = await apiFetch<SellerChatResponse>("/v1/chat/seller");
    if (ok && data?.messages) {
      setLoadFailed(false);
      setMessages(data.messages);
      // Det som syns på skärmen räknas som läst, även det som kommer in medan
      // sidan är öppen.
      const unread = data.messages.some((m) => !m.fromMe && !m.isBroadcast && !m.readAt);
      const first = !loadedOnce.current;
      loadedOnce.current = true;
      if (unread && (first || document.visibilityState === "visible")) {
        apiFetch("/v1/chat/seller/read", { method: "POST", body: {} }).catch(
          () => {}
        );
      }
    } else if (!loadedOnce.current) {
      setLoadFailed(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [load]);

  async function send(body: string): Promise<boolean> {
    try {
      const { ok, data } = await apiFetch<{ message: ChatMessage; error?: string }>(
        "/v1/chat/seller",
        { method: "POST", body: { body } }
      );
      if (ok && data?.message) {
        setMessages((prev) => [...prev, data.message]);
        return true;
      }
      toast(data?.error || t.sendFailed, "error");
    } catch {
      toast(t.sendFailed, "error");
    }
    return false;
  }

  return (
    <div className="page-enter space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t.title}</h1>
        <p className="text-sm text-muted-foreground">{t.subtitle}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageCircle className="h-4 w-4 text-brand-500" />
            {t.conversation}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadFailed && (
            <div className="mb-4">
              <LoadError message={t.loadFailed} onRetry={load} inline />
            </div>
          )}
          <ChatThread
            messages={messages}
            onSend={send}
            loading={loading}
            emptyText={t.empty}
            placeholder={t.placeholder}
          />
        </CardContent>
      </Card>
    </div>
  );
}
