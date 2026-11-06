const recipes = [
    {
        id: "1",
        title: "Placeholder",
        blurb: "Placeholder",
        minutes: 0,
        serves: 0,
        image: "",
        ingredients: ["Placeholder","Placeholder"],
        steps: ["Placeholder","Placeholder"]
    },
    {
        id: "2",
        title: "Placeholder",
        blurb: "Placeholder",
        minutes: 0,
        serves: 0,
        image: "",
        ingredients: ["Placeholder","Placeholder"],
        steps: ["Placeholder","Placeholder"]
    },
    {
        id: "3",
        title: "Placeholder",
        blurb: "Placeholder",
        minutes: 0,
        serves: 0,
        image: "",
        ingredients: ["Placeholder","Placeholder"],
        steps: ["Placeholder","Placeholder"]
    }
];

function renderShelf(list){
    const shelf = document.getElementById("shelf");
    shelf.innerHTML = "";

    list.forEach(recipe => {
        const card = document.createElement("article");
        card.className = "card";
        card.innerHTML = `
            <img src="${recipe.image}" alt="">
            <div class="info">
                <h2>${recipe.title}</h2>
                <p>${recipe.blurb}</p>
                <p>${recipe.minutes} min - serves ${recipe.serves}</p>
            </div>
        `;
        shelf.appendChild(card);
    });
}
renderShelf(recipes);