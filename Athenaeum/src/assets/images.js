import LP from "./books/LP.jpg";
import BM from "./books/BM.jpg";
import DTL from "./books/DTL.jpg";
import CL from "./books/CL.jpg";
import AH from "./books/AH.jpg";
import N5M from "./books/N5M.jpg";
import surrounded from "./books/surrounded.jpg";
import MRI from "./books/MRI.jpg";
import ARW from "./books/ARW.jpg";

import news1 from "./news/news1.png";
import news2 from "./news/news2.png";
import news3 from "./news/news3.png";
import news4 from "./news/news4.png";

export const COVERS = { LP, BM, DTL, CL, AH, N5M, surrounded, MRI, ARW };

/** Kunci gambar bawaan ("LP") atau URL http(s) -> alamat gambar; null bila tidak ada */
export const coverImage = (cover) =>
  COVERS[cover] ?? (/^https?:\/\/\S+$/.test(cover ?? "") ? cover : null);

export const NEWS_IMAGES = { news1, news2, news3, news4 };
