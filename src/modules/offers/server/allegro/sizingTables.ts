"use server";

import axios from "axios";
import { getAllegroUserAccessToken } from "@/integrations/allegro/auth";
import { handleAllegroApiError } from "@/integrations/allegro/errorHandlers";
import { getSingleAllegroHeaders } from "@/integrations/allegro/global";
import {
  AllegroSizingTable,
  AllegroSizingTableSchema,
} from "@/modules/catalog/schemas";
import { requireUser } from "@/server/auth/guards";
import { getAllegroEnv } from "@/server/env";

const sizeTablesUrl = () =>
  `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}/sale/size-tables`;

export async function getAllegroSizingTables(account: "AL1" = "AL1") {
  const accessToken = await getAllegroUserAccessToken(account);
  const allegroHeaders = getSingleAllegroHeaders(accessToken);

  try {
    const response = await axios.get(sizeTablesUrl(), {
      headers: allegroHeaders,
    });
    return response.data.tables;
  } catch (error) {
    handleAllegroApiError(
      error,
      "Błąd podczas pobierania tabel rozmiarów z Allegro",
    );
  }
}

export async function getAllegroSizingTable(
  id: string,
  account: "AL1" = "AL1",
): Promise<AllegroSizingTable | undefined> {
  if (!id || id.trim() === "") {
    throw new Error("Brak id tabeli rozmiarów.");
  }

  const accessToken = await getAllegroUserAccessToken(account);
  const allegroHeaders = getSingleAllegroHeaders(accessToken);

  try {
    const response = await axios.get(`${sizeTablesUrl()}/${id}`, {
      headers: allegroHeaders,
    });
    return AllegroSizingTableSchema.parse(response.data);
  } catch (error) {
    handleAllegroApiError(
      error,
      "Błąd podczas pobierania tabeli rozmiarów z Allegro",
    );
  }
}

export async function createAllegroSizingTable(
  allegroSizingTable: Omit<AllegroSizingTable, "template">,
) {
  await requireUser();

  const accessToken = await getAllegroUserAccessToken();
  const allegroHeaders = getSingleAllegroHeaders(accessToken);

  AllegroSizingTableSchema.partial().parse(allegroSizingTable);

  try {
    const templatesResp = await axios.get(`${sizeTablesUrl()}-templates`, {
      headers: allegroHeaders,
    });

    const templates: { id: string; name: string; [key: string]: any }[] =
      templatesResp.data.templates;
    if (templates.length === 0) {
      throw new Error("Nie znaleziono szablonów tabel rozmiarów.");
    }

    const shoesTemplate = templates.find(
      (template) => template.name === "Obuwie - wkładka",
    );

    if (!shoesTemplate) {
      throw new Error("Nie znaleziono szablonu tabeli rozmiarów dla obuwia.");
    }

    const response = await axios.post(
      sizeTablesUrl(),
      { ...allegroSizingTable, template: { id: shoesTemplate.id } },
      {
        headers: allegroHeaders,
      },
    );
    return response.data.id as string;
  } catch (error) {
    handleAllegroApiError(
      error,
      "Błąd podczas tworzenia tabeli rozmiarów w Allegro",
    );
  }
}

export async function updateAllegroSizingTable(
  id: string,
  updateData: Omit<AllegroSizingTable, "template">,
) {
  await requireUser();

  AllegroSizingTableSchema.partial().parse(updateData);

  const accessToken = await getAllegroUserAccessToken();
  const allegroHeaders = getSingleAllegroHeaders(accessToken);

  try {
    const response = await axios.put(`${sizeTablesUrl()}/${id}`, updateData, {
      headers: allegroHeaders,
    });
    return response.data;
  } catch (error) {
    handleAllegroApiError(
      error,
      "Błąd podczas aktualizacji tabeli rozmiarów w Allegro",
    );
  }
}
