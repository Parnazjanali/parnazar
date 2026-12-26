import LandingUI, { type DynamicCollectionItem } from "@/components/LandingUI";
import pb from "@/lib/pocketbase";
import { getMetalGramPrices } from "@/lib/product-detail";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let products = [];
  let collections: DynamicCollectionItem[] = [];
  let goldRate = 25658600;
  let silverRate = 350000;

  try {
    const [recordsPage, colRecords, rates] = await Promise.all([
      pb.collection("products").getList(1, 24, {
        sort: "-created",
        expand: "category",
        filter: "isactive != false",
        requestKey: null,
      }),
      pb
        .collection("exclusive_collections")
        .getFullList<DynamicCollectionItem>({
          sort: "sort_order",
          filter: "featured = true && is_visible != false",
          requestKey: null,
        })
        .catch(() => []),
      getMetalGramPrices(),
    ]);

    products = JSON.parse(JSON.stringify(recordsPage.items));
    collections = JSON.parse(JSON.stringify(colRecords));
    goldRate = rates.goldRate;
    silverRate = rates.silverRate;
  } catch (error) {
    console.error("Error fetching homepage data from PocketBase:", error);
  }

  return (
    <LandingUI
      initialProducts={products}
      initialCollections={collections}
      initialGoldRate={goldRate}
      initialSilverRate={silverRate}
    />
  );
}
